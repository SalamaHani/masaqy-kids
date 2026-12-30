import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import type { EventEnvelope, NotificationItem, NotificationPage } from '@masaqy/contracts';
import type { Notification, Prisma } from '../generated/prisma';
import { PrismaService } from './common';
import { NOTIFICATIONS_CONFIG, type NotificationsConfig } from './config';
import { MAILER, type Mailer } from './mailer';
import { PEERS, type Peers } from './peers';
import {
  messagesFor,
  reminderFor,
  renderEmail,
  type Message,
  type MessageContent,
} from './templates';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** after this many tries an email is given up (about a day and a half of backoff) */
export const MAX_EMAIL_ATTEMPTS = 8;
/** read notifications and sent emails are deleted after this (they name children) */
const KEEP_READ_DAYS = 180;
const KEEP_SENT_EMAIL_DAYS = 30;

function view(n: Notification): NotificationItem {
  return {
    id: n.id,
    kind: n.kind,
    title: { ar: n.titleAr, en: n.titleEn },
    body: { ar: n.bodyAr, en: n.bodyEn },
    link: n.link,
    readAt: n.readAt?.toISOString() ?? null,
    createdAt: n.createdAt.toISOString(),
  };
}

/** minutes to wait before attempt n+1: 1, 2, 4 … capped at 6 hours */
export function backoffMinutes(attempts: number): number {
  return Math.min(2 ** Math.max(0, attempts - 1), 360);
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(NOTIFICATIONS_CONFIG) private readonly config: NotificationsConfig,
    @Inject(PEERS) private readonly peers: Peers,
    @Inject(MAILER) private readonly mailer: Mailer,
  ) {}

  // ---------- intake ----------

  /** Handles one domain event. Safe to call twice with the same event: the second does nothing. */
  async handleEvent(event: EventEnvelope): Promise<boolean> {
    return this.deliver(event.id, event.type, messagesFor(event, this.config.TEAM_ALERT_EMAILS));
  }

  /**
   * Writes the inbox rows and queued emails for one cause, in one transaction, guarded by the
   * ProcessedEvent key. No network calls here: a slow neighbour cannot make an event fail.
   * Returns false when the cause was already handled.
   */
  async deliver(key: string, type: string, messages: Message[]): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const claimed = await tx.processedEvent.createMany({
        data: [{ key, type }],
        skipDuplicates: true,
      });
      if (!claimed.count) return false;
      const inbox = messages.filter((m) => m.inbox);
      if (inbox.length)
        await tx.notification.createMany({
          data: inbox.map((m) => ({
            userId: m.inbox!.userId,
            kind: m.inbox!.kind,
            titleAr: m.title.ar.slice(0, 200),
            titleEn: m.title.en.slice(0, 200),
            bodyAr: m.body.ar.slice(0, 1000),
            bodyEn: m.body.en.slice(0, 1000),
            link: m.link,
          })),
        });
      const emails = messages.filter((m) => m.email);
      if (emails.length)
        await tx.emailDelivery.createMany({
          data: emails.map((m) => ({
            sourceKey: key,
            recipient: m.recipient,
            content: {
              title: { ...m.title },
              body: { ...m.body },
              link: m.link,
            } satisfies Prisma.InputJsonObject,
          })),
          skipDuplicates: true,
        });
      return true;
    });
  }

  // ---------- the inbox ----------

  async list(userId: string, q: { cursor?: unknown; limit?: unknown }): Promise<NotificationPage> {
    const take = Math.min(Math.max(Number(q.limit) || 20, 1), 50);
    let before: { createdAt: Date; id: string } | null = null;
    if (q.cursor !== undefined && q.cursor !== '') {
      if (typeof q.cursor !== 'string' || !UUID.test(q.cursor))
        throw new BadRequestException('cursor must be a notification id.');
      before = await this.prisma.notification.findFirst({
        where: { id: q.cursor, userId },
        select: { createdAt: true, id: true },
      });
      if (!before) return { items: [], nextCursor: null, unread: await this.unread(userId) };
    }
    const [rows, unread] = await Promise.all([
      this.prisma.notification.findMany({
        where: {
          userId,
          ...(before
            ? {
                OR: [
                  { createdAt: { lt: before.createdAt } },
                  { createdAt: before.createdAt, id: { lt: before.id } },
                ],
              }
            : {}),
        },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: take + 1,
      }),
      this.unread(userId),
    ]);
    const items = rows.slice(0, take).map(view);
    return { items, nextCursor: rows.length > take ? items[items.length - 1]!.id : null, unread };
  }

  unread(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, readAt: null } });
  }

  /** Marks one of the user's own notifications as read (someone else's id changes nothing). */
  async markRead(userId: string, id: string): Promise<{ unread: number }> {
    await this.prisma.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { unread: await this.unread(userId) };
  }

  async markAllRead(userId: string): Promise<{ unread: number }> {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { unread: 0 };
  }

  // ---------- sending emails ----------

  /**
   * One pass of the sender: takes due emails, looks up the people's addresses and languages,
   * renders and sends. Each row is leased first so two instances never send the same email.
   * Returns how many were sent. Public for tests.
   */
  async sendDueEmails(now = new Date(), batch = 20): Promise<number> {
    const due = await this.prisma.emailDelivery.findMany({
      where: { status: 'PENDING', nextAttemptAt: { lte: now } },
      orderBy: { nextAttemptAt: 'asc' },
      take: batch,
    });
    const leaseUntil = new Date(now.getTime() + 5 * 60_000);
    const mine: typeof due = [];
    for (const row of due) {
      const lease = await this.prisma.emailDelivery.updateMany({
        where: { id: row.id, status: 'PENDING', nextAttemptAt: row.nextAttemptAt },
        data: { nextAttemptAt: leaseUntil },
      });
      if (lease.count) mine.push(row);
    }
    if (!mine.length) return 0;

    const userIds = [
      ...new Set(
        mine.filter((r) => r.recipient.startsWith('user:')).map((r) => r.recipient.slice(5)),
      ),
    ];
    let contacts: Awaited<ReturnType<Peers['users']>>;
    try {
      contacts = userIds.length ? await this.peers.users(userIds) : [];
    } catch (err) {
      this.logger.warn({ err }, 'identity unavailable: emails postponed');
      await Promise.all(mine.map((r) => this.failed(r, 'identity unavailable', now)));
      return 0;
    }
    const byId = new Map(contacts.map((c) => [c.id, c]));

    let sent = 0;
    for (const row of mine) {
      const content = row.content as unknown as MessageContent;
      let to: string;
      let mail;
      if (row.recipient.startsWith('user:')) {
        const c = byId.get(row.recipient.slice(5));
        if (!c || !c.active || !c.email) {
          await this.prisma.emailDelivery.update({
            where: { id: row.id },
            data: { status: 'SKIPPED', lastError: c ? 'account disabled' : 'unknown user' },
          });
          continue;
        }
        to = c.email;
        mail = renderEmail(content, c.locale, this.config.PUBLIC_WEB_URL, c.name);
      } else {
        to = row.recipient;
        mail = renderEmail(content, 'ar', this.config.PUBLIC_WEB_URL);
      }
      try {
        await this.mailer.send(to, mail);
        await this.prisma.emailDelivery.update({
          where: { id: row.id },
          data: { status: 'SENT', sentAt: new Date(), attempts: { increment: 1 }, lastError: '' },
        });
        sent++;
      } catch (err) {
        this.logger.warn({ err, emailId: row.id }, 'email send failed');
        await this.failed(row, err instanceof Error ? err.message : String(err), now);
      }
    }
    return sent;
  }

  private async failed(row: { id: string; attempts: number }, error: string, now: Date) {
    const attempts = row.attempts + 1;
    await this.prisma.emailDelivery.update({
      where: { id: row.id },
      data:
        attempts >= MAX_EMAIL_ATTEMPTS
          ? { status: 'FAILED', attempts, lastError: error.slice(0, 300) }
          : {
              attempts,
              lastError: error.slice(0, 300),
              nextAttemptAt: new Date(now.getTime() + backoffMinutes(attempts) * 60_000),
            },
    });
  }

  // ---------- reminders and housekeeping ----------

  /**
   * Queues a reminder for every child with a session in the next REMINDER_HOURS_BEFORE hours.
   * Each (session, child) is reminded once, however often this runs. Returns how many were new.
   */
  async queueReminders(now = new Date()): Promise<number> {
    const to = new Date(now.getTime() + this.config.REMINDER_HOURS_BEFORE * 3600_000);
    const sessions = await this.peers.upcomingSessions(now, to);
    let queued = 0;
    for (const s of sessions)
      for (const a of s.attendees)
        if (
          await this.deliver(`reminder:${s.sessionId}:${a.enrollmentId}`, 'reminder', [
            reminderFor(s, a),
          ])
        )
          queued++;
    return queued;
  }

  /** Forgets old read notifications, old sent emails and old idempotency keys. */
  async cleanUp(now = new Date()): Promise<void> {
    const days = (n: number) => new Date(now.getTime() - n * 86_400_000);
    await this.prisma.notification.deleteMany({
      where: { readAt: { lt: days(KEEP_READ_DAYS) } },
    });
    await this.prisma.emailDelivery.deleteMany({
      where: { status: { in: ['SENT', 'SKIPPED'] }, createdAt: { lt: days(KEEP_SENT_EMAIL_DAYS) } },
    });
    // RabbitMQ never redelivers anything this old
    await this.prisma.processedEvent.deleteMany({
      where: { processedAt: { lt: days(KEEP_READ_DAYS) } },
    });
  }
}
