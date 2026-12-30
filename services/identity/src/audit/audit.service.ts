import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../../generated/prisma';
import type { RequestContext } from '../common/request-context';
import { PrismaService } from '../prisma/prisma.service';

export type AuditAction =
  | 'user.registered'
  | 'user.email_verified'
  | 'user.profile_updated'
  | 'user.invited'
  | 'user.status_changed'
  | 'user.roles_changed'
  | 'auth.login'
  | 'auth.login_failed'
  | 'auth.locked'
  | 'auth.logout'
  | 'auth.refresh_reuse'
  | 'auth.password_reset_requested'
  | 'auth.password_reset'
  | 'auth.password_changed'
  | 'session.revoked'
  | 'child.created'
  | 'child.updated'
  | 'child.deleted'
  | 'child.pin_set'
  | 'child.pin_removed'
  | 'consent.changed'
  | 'auth.child_login'
  | 'auth.child_login_failed'
  | 'auth.child_session_opened'
  | 'children.listed_by_staff';

export interface AuditEntry {
  action: AuditAction;
  actorId?: string | null;
  targetType?: string;
  targetId?: string;
  /** never put passwords, tokens or a child's personal data here */
  metadata?: Prisma.InputJsonObject;
}

export interface AuditQuery {
  actorId?: string;
  targetId?: string;
  action?: string;
  cursor?: string;
  take: number;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Writes one entry. If the audit write fails, the caller's action still succeeds,
   * but the failure is logged as an error so it gets noticed.
   */
  async record(entry: AuditEntry, ctx?: RequestContext): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          action: entry.action,
          actorId: entry.actorId ?? null,
          targetType: entry.targetType,
          targetId: entry.targetId,
          metadata: entry.metadata,
          ip: ctx?.ip ?? null,
          requestId: ctx?.requestId ?? null,
        },
      });
    } catch (err) {
      this.logger.error({ err, action: entry.action }, 'audit write failed');
    }
  }

  async list(q: AuditQuery) {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        actorId: q.actorId,
        targetId: q.targetId,
        action: q.action,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.take + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > q.take;
    const items = hasMore ? rows.slice(0, q.take) : rows;
    return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
  }
}
