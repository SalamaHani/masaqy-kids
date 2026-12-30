import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common';
import { MAX_EMAIL_ATTEMPTS, NotificationsService } from '../src/notifications.service';
import { bootApp, event, FakeMailer, FakePeers, tokenFor } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
let svc: NotificationsService;
const mailer = new FakeMailer();
const peers = new FakePeers();
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const course = { ar: 'روبوت المشي', en: 'Walking robot' };

const paid = (parentId: string) =>
  event('billing.order.paid', {
    orderId: randomUUID(),
    parentId,
    childName: 'ليان',
    courseName: course,
    amount: 45050,
    currency: 'SAR',
    receiptNumber: 'MK-2026-000001',
  });

/** run the sender as if `minutes` had passed, so postponed emails are due */
const sendAt = (minutes = 0) => svc.sendDueEmails(new Date(Date.now() + minutes * 60_000));

beforeAll(async () => {
  app = await bootApp(mailer, peers);
  prisma = app.get(PrismaService);
  svc = app.get(NotificationsService);
});
afterAll(() => app.close());
beforeEach(() => {
  mailer.sent = [];
  mailer.down = false;
  peers.identityDown = false;
});

describe('events', () => {
  it('a paid order lands in the inbox and is emailed in the parent’s language, once', async () => {
    const parentId = peers.addUser('en');
    const e = paid(parentId);
    expect(await svc.handleEvent(e)).toBe(true);
    // RabbitMQ delivers at least once: the same event again changes nothing
    expect(await svc.handleEvent(e)).toBe(false);

    const inbox = await prisma.notification.findMany({ where: { userId: parentId } });
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({
      kind: 'PAYMENT',
      link: `/parent/orders/${e.payload.orderId}`,
    });
    expect(inbox[0]!.bodyAr).toContain('450.50 ر.س');
    expect(inbox[0]!.bodyEn).toContain('SAR 450.50');

    expect(await sendAt()).toBe(1);
    expect(mailer.sent).toHaveLength(1);
    const { to, mail } = mailer.sent[0]!;
    expect(to).toBe(peers.contacts.get(parentId)!.email);
    expect(mail.subject).toContain('Payment received');
    expect(mail.html).toContain('dir="ltr"');
    expect(mail.html).toContain(`http://localhost:3100/en/parent/orders/${e.payload.orderId}`);
    expect(await sendAt()).toBe(0);
  });

  it('Arabic emails are right-to-left, and names are escaped', async () => {
    const parentId = peers.addUser('ar');
    await svc.handleEvent(
      event('lms.certificate.issued', {
        certificateId: randomUUID(),
        childId: randomUUID(),
        parentId,
        childName: '<b>ليان</b>',
        courseName: course,
        code: 'ABCD-1234',
      }),
    );
    await sendAt();
    const { mail } = mailer.sent[0]!;
    expect(mail.html).toContain('dir="rtl"');
    expect(mail.html).not.toContain('<b>ليان</b>');
    expect(mail.html).toContain('&lt;b&gt;');
  });

  it('homework reviews go to the inbox only; forms alert the team by email only', async () => {
    const parentId = peers.addUser();
    await svc.handleEvent(
      event('lms.submission.reviewed', {
        submissionId: randomUUID(),
        childId: randomUUID(),
        parentId,
        childName: 'ليان',
        assignmentTitle: { ar: 'تصميم ذراع', en: 'Arm design' },
      }),
    );
    const formId = randomUUID();
    await svc.handleEvent(event('cms.form.submitted', { formId, kind: 'partnership' }));
    expect(await prisma.notification.count({ where: { userId: parentId } })).toBe(1);
    await sendAt();
    expect(mailer.sent.map((m) => m.to)).toEqual(['team@masaqy.local']);
    expect(mailer.sent[0]!.mail.html).toContain(`/ar/admin/partnerships/${formId}`);
  });

  it('support: a new ticket alerts the team; an answer reaches the parent in the inbox and by email', async () => {
    const parentId = peers.addUser();
    const ticketId = randomUUID();
    await svc.handleEvent(event('support.ticket.opened', { ticketId, number: 1001 }));
    await svc.handleEvent(
      event('support.ticket.replied', {
        ticketId,
        number: 1001,
        parentId,
        subject: 'الدرس لا يفتح',
      }),
    );
    const inbox = await prisma.notification.findMany({ where: { userId: parentId } });
    expect(inbox.map((n) => n.kind)).toEqual(['SUPPORT']);
    await sendAt();
    expect(mailer.sent.map((m) => m.to).sort()).toEqual(
      expect.arrayContaining(['team@masaqy.local']),
    );
    expect(mailer.sent).toHaveLength(2);
    expect(mailer.sent.some((m) => m.mail.html.includes(`/ar/admin/support/${ticketId}`))).toBe(
      true,
    );
    expect(mailer.sent.some((m) => m.mail.html.includes(`/parent/support/${ticketId}`))).toBe(true);
  });

  it('disabled or unknown accounts get no email', async () => {
    const disabled = peers.addUser('ar', false);
    await svc.handleEvent(paid(disabled));
    await svc.handleEvent(paid(randomUUID()));
    expect(await sendAt()).toBe(0);
    expect(mailer.sent).toHaveLength(0);
    expect(
      await prisma.emailDelivery.count({
        where: { recipient: `user:${disabled}`, status: 'SKIPPED' },
      }),
    ).toBe(1);
  });
});

describe('sending', () => {
  it('a mail server outage postpones emails with backoff, then gives up', async () => {
    const parentId = peers.addUser();
    await svc.handleEvent(paid(parentId));
    const row = () =>
      prisma.emailDelivery.findFirstOrThrow({ where: { recipient: `user:${parentId}` } });

    mailer.down = true;
    expect(await sendAt()).toBe(0);
    expect(await row()).toMatchObject({ status: 'PENDING', attempts: 1, lastError: 'smtp down' });
    // not due again straight away
    expect(await sendAt()).toBe(0);
    expect((await row()).attempts).toBe(1);

    mailer.down = false;
    expect(await sendAt(2)).toBe(1);
    expect(await row()).toMatchObject({ status: 'SENT', attempts: 2 });

    // a message that never gets through ends as FAILED
    const other = peers.addUser();
    await svc.handleEvent(paid(other));
    mailer.down = true;
    for (let i = 0; i < MAX_EMAIL_ATTEMPTS; i++) await sendAt(60 * 24 * (i + 1));
    expect(
      await prisma.emailDelivery.findFirstOrThrow({ where: { recipient: `user:${other}` } }),
    ).toMatchObject({ status: 'FAILED', attempts: MAX_EMAIL_ATTEMPTS });
  });

  it('an identity outage postpones emails instead of dropping them', async () => {
    const parentId = peers.addUser();
    await svc.handleEvent(paid(parentId));
    peers.identityDown = true;
    expect(await sendAt()).toBe(0);
    peers.identityDown = false;
    expect(await sendAt(2)).toBe(1);
    expect(mailer.sent[0]!.to).toBe(peers.contacts.get(parentId)!.email);
  });
});

describe('reminders', () => {
  it('each child is reminded once per session, only within the window', async () => {
    const parentId = peers.addUser();
    const soon = {
      sessionId: randomUUID(),
      startsAt: new Date(Date.now() + 20 * 3600_000).toISOString(),
      minutes: 90,
      courseName: course,
      location: { ar: 'مركز الرياض', en: 'Riyadh centre' },
      attendees: [
        { enrollmentId: randomUUID(), parentId, childName: 'ليان' },
        { enrollmentId: randomUUID(), parentId, childName: 'عمر' },
      ],
    };
    const later = {
      ...soon,
      sessionId: randomUUID(),
      startsAt: new Date(Date.now() + 40 * 3600_000).toISOString(),
    };
    peers.sessions = [soon, later];
    expect(await svc.queueReminders()).toBe(2);
    expect(await svc.queueReminders()).toBe(0);
    const inbox = await prisma.notification.findMany({
      where: { userId: parentId, kind: 'REMINDER' },
    });
    expect(inbox).toHaveLength(2);
    expect(inbox.map((n) => n.bodyAr).join()).toContain('مركز الرياض');
    expect(await sendAt()).toBe(2);
  });
});

describe('inbox API', () => {
  it('lists newest first with paging and an unread count; read marks only your own', async () => {
    const parentId = peers.addUser();
    for (let i = 0; i < 3; i++) await svc.handleEvent(paid(parentId));
    const token = await tokenFor({ sub: parentId });

    const first = await http().get('/notifications?limit=2').set(bearer(token)).expect(200);
    expect(first.body.items).toHaveLength(2);
    expect(first.body.unread).toBe(3);
    expect(first.body.nextCursor).toBe(first.body.items[1].id);
    const second = await http()
      .get(`/notifications?limit=2&cursor=${first.body.nextCursor}`)
      .set(bearer(token))
      .expect(200);
    expect(second.body.items).toHaveLength(1);
    expect(second.body.nextCursor).toBeNull();
    const ids = [...first.body.items, ...second.body.items].map((n: { id: string }) => n.id);
    expect(new Set(ids).size).toBe(3);

    // someone else cannot read or mark these
    const stranger = await tokenFor();
    expect(
      (await http().get('/notifications').set(bearer(stranger)).expect(200)).body.items,
    ).toEqual([]);
    await http()
      .post(`/notifications/${ids[0]}/read`)
      .set(bearer(stranger))
      .expect(200, { unread: 0 });
    await http().get('/notifications/unread-count').set(bearer(token)).expect(200, { unread: 3 });

    await http()
      .post(`/notifications/${ids[0]}/read`)
      .set(bearer(token))
      .expect(200, { unread: 2 });
    await http().post('/notifications/read-all').set(bearer(token)).expect(200, { unread: 0 });
    await http().get('/notifications/unread-count').set(bearer(token)).expect(200, { unread: 0 });
  });

  it('needs an adult token, and checks its input', async () => {
    await http().get('/notifications').expect(401);
    const kid = await tokenFor({ roles: ['CHILD'], scope: 'child' });
    await http().get('/notifications').set(bearer(kid)).expect(403);
    const token = await tokenFor();
    await http().get('/notifications?cursor=nope').set(bearer(token)).expect(400);
    await http().post('/notifications/nope/read').set(bearer(token)).expect(400);
  });
});
