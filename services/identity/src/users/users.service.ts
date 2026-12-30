import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { STAFF_ROLES, type AccessTokenClaims, type Role } from '@masaqy/contracts';
import { Prisma, type UserStatus } from '../../generated/prisma';
import { AuditService } from '../audit/audit.service';
import { OneTimeTokenService } from '../auth/one-time-token.service';
import { SessionService } from '../auth/session.service';
import { normalizeEmail } from '../common/crypto';
import type { RequestContext } from '../common/request-context';
import { MailService } from '../mail/mail.service';
import { ROLE_LABELS, staffInviteMail } from '../mail/templates';
import { PrismaService } from '../prisma/prisma.service';
import { toUserView, userWithRoles } from './user-view';

export interface UserListQuery {
  q?: string;
  role?: Role;
  status?: UserStatus;
  cursor?: string;
  take: number;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly oneTime: OneTimeTokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
  ) {}

  // ---------- the signed-in user ----------

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: userWithRoles,
    });
    if (!user) throw new NotFoundException('Account not found.');
    return toUserView(user);
  }

  async updateMe(
    userId: string,
    data: { name?: string; phone?: string; locale?: 'ar' | 'en' },
    ctx: RequestContext,
  ) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data,
      include: userWithRoles,
    });
    await this.audit.record(
      {
        action: 'user.profile_updated',
        actorId: userId,
        targetType: 'user',
        targetId: userId,
        metadata: { fields: Object.keys(data) },
      },
      ctx,
    );
    return toUserView(user);
  }

  async mySessions(userId: string, currentSessionId: string) {
    const rows = await this.sessions.listActive(userId);
    return rows.map((s) => ({ ...s, current: s.id === currentSessionId }));
  }

  /** Ends one of the caller's own sessions. Another user's session id is reported as not found. */
  async revokeMySession(userId: string, sessionId: string, ctx: RequestContext) {
    const session = await this.prisma.session.findFirst({ where: { id: sessionId, userId } });
    if (!session) throw new NotFoundException('Session not found.');
    await this.sessions.revoke(session.id, 'user_revoked');
    await this.audit.record(
      { action: 'session.revoked', actorId: userId, targetType: 'session', targetId: session.id },
      ctx,
    );
  }

  // ---------- administration ----------

  async list(q: UserListQuery) {
    const where: Prisma.UserWhereInput = {
      status: q.status,
      ...(q.role ? { roles: { some: { role: { key: q.role } } } } : {}),
      ...(q.q
        ? {
            OR: [
              { email: { contains: q.q.toLowerCase() } },
              { name: { contains: q.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const rows = await this.prisma.user.findMany({
      where,
      include: userWithRoles,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.take + 1,
      ...(q.cursor ? { cursor: { id: q.cursor }, skip: 1 } : {}),
    });
    const hasMore = rows.length > q.take;
    const items = (hasMore ? rows.slice(0, q.take) : rows).map(toUserView);
    return { items, nextCursor: hasMore ? items[items.length - 1]!.id : null };
  }

  async get(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, include: userWithRoles });
    if (!user) throw new NotFoundException('User not found.');
    return toUserView(user);
  }

  /** Invites a staff member. They choose their own password from the emailed link. */
  async inviteStaff(
    actor: AccessTokenClaims,
    input: { name: string; email: string; role: Role; locale?: 'ar' | 'en' },
    ctx: RequestContext,
  ) {
    if (!STAFF_ROLES.includes(input.role)) {
      throw new BadRequestException('Only staff roles can be invited.');
    }
    if (input.role === 'ADMIN' && !actor.perms.includes('roles.manage')) {
      throw new ForbiddenException('Only an administrator with role management can invite admins.');
    }
    const email = normalizeEmail(input.email);
    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          name: input.name,
          locale: input.locale ?? 'ar',
          roles: { create: { role: { connect: { key: input.role } } } },
        },
        include: userWithRoles,
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('A user with this email already exists.');
      }
      throw err;
    }

    const token = await this.oneTime.issue(user.id, 'STAFF_INVITE');
    const locale = user.locale === 'en' ? 'en' : 'ar';
    await this.mail.send(
      email,
      staffInviteMail(
        locale,
        user.name,
        ROLE_LABELS[locale][input.role] ?? input.role,
        this.mail.link(locale, '/reset-password', { token, invite: '1' }),
      ),
    );
    await this.audit.record(
      {
        action: 'user.invited',
        actorId: actor.sub,
        targetType: 'user',
        targetId: user.id,
        metadata: { role: input.role },
      },
      ctx,
    );
    return toUserView(user);
  }

  async setStatus(actor: AccessTokenClaims, id: string, status: UserStatus, ctx: RequestContext) {
    if (id === actor.sub) throw new BadRequestException('You cannot change your own status.');
    const target = await this.prisma.user.findUnique({ where: { id }, include: userWithRoles });
    if (!target) throw new NotFoundException('User not found.');
    if (status === 'DISABLED' && target.roles.some((r) => r.role.key === 'ADMIN')) {
      await this.assertAnotherActiveAdmin(id);
    }

    const user = await this.prisma.user.update({
      where: { id },
      data: { status },
      include: userWithRoles,
    });
    const ended =
      status === 'DISABLED' ? await this.sessions.revokeAllForUser(id, 'user_disabled') : 0;
    await this.audit.record(
      {
        action: 'user.status_changed',
        actorId: actor.sub,
        targetType: 'user',
        targetId: id,
        metadata: { status, sessionsEnded: ended },
      },
      ctx,
    );
    return toUserView(user);
  }

  async setRoles(actor: AccessTokenClaims, id: string, roles: Role[], ctx: RequestContext) {
    const unique = [...new Set(roles)];
    if (unique.includes('CHILD')) {
      throw new BadRequestException(
        'Child accounts are created by parents, not by role assignment.',
      );
    }
    if (id === actor.sub && !unique.includes('ADMIN')) {
      throw new BadRequestException('You cannot remove your own admin role.');
    }
    const target = await this.prisma.user.findUnique({ where: { id }, include: userWithRoles });
    if (!target) throw new NotFoundException('User not found.');
    const before = target.roles.map((r) => r.role.key).sort();
    if (before.includes('ADMIN') && !unique.includes('ADMIN'))
      await this.assertAnotherActiveAdmin(id);

    const roleRows = await this.prisma.role.findMany({ where: { key: { in: unique } } });
    const user = await this.prisma.$transaction(async (tx) => {
      await tx.userRole.deleteMany({ where: { userId: id } });
      await tx.userRole.createMany({ data: roleRows.map((r) => ({ userId: id, roleId: r.id })) });
      return tx.user.findUniqueOrThrow({ where: { id }, include: userWithRoles });
    });
    // new roles take effect at the next sign-in or token refresh; end sessions when access shrinks
    const removed = before.filter((r) => !unique.includes(r as Role));
    const ended = removed.length ? await this.sessions.revokeAllForUser(id, 'roles_changed') : 0;
    await this.audit.record(
      {
        action: 'user.roles_changed',
        actorId: actor.sub,
        targetType: 'user',
        targetId: id,
        metadata: { before, after: unique.sort(), sessionsEnded: ended },
      },
      ctx,
    );
    return toUserView(user);
  }

  /** The platform must always keep at least one active administrator. */
  private async assertAnotherActiveAdmin(excludingId: string) {
    const others = await this.prisma.user.count({
      where: {
        id: { not: excludingId },
        status: 'ACTIVE',
        roles: { some: { role: { key: 'ADMIN' } } },
      },
    });
    if (others === 0)
      throw new BadRequestException('The platform needs at least one active administrator.');
  }
}
