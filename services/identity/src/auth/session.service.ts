import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { AUTH_ERRORS } from '@masaqy/contracts';
import { problem } from '@masaqy/nest-common';
import type { Session } from '../../generated/prisma';
import { randomSecret, safeEqualHex, sha256 } from '../common/crypto';
import type { RequestContext } from '../common/request-context';
import { IDENTITY_CONFIG, type IdentityConfig } from '../config';
import { PrismaService } from '../prisma/prisma.service';

export const CHILD_SESSION_DAYS = 7;

const REFRESH_FORMAT =
  /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})$/;

export function parseRefreshToken(token: string): { sessionId: string; secret: string } | null {
  const m = REFRESH_FORMAT.exec(token);
  return m ? { sessionId: m[1]!, secret: m[2]! } : null;
}

export type RotateResult =
  | { ok: true; session: Session; refreshToken: string }
  | { ok: false; reason: 'invalid' | 'reused'; session?: Session };

/**
 * Refresh-token sessions with rotation and reuse detection.
 * Every refresh replaces the secret. If an old secret comes back, someone copied it:
 * the whole session is revoked and the user has to sign in again.
 */
@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(IDENTITY_CONFIG) private readonly config: IdentityConfig,
  ) {}

  /** Child sessions last a week at most; adult sessions REFRESH_TOKEN_TTL_DAYS. */
  private expiry(isChild = false): Date {
    const days = isChild
      ? Math.min(CHILD_SESSION_DAYS, this.config.REFRESH_TOKEN_TTL_DAYS)
      : this.config.REFRESH_TOKEN_TTL_DAYS;
    return new Date(Date.now() + days * 86_400_000);
  }

  /** userId is always the adult account; for a child session, it is the owning parent. */
  async create(
    userId: string,
    ctx: RequestContext,
    childId?: string,
  ): Promise<{ session: Session; refreshToken: string }> {
    const secret = randomSecret();
    const session = await this.prisma.session.create({
      data: {
        userId,
        childId: childId ?? null,
        refreshTokenHash: sha256(secret),
        userAgent: ctx.userAgent,
        ip: ctx.ip,
        expiresAt: this.expiry(Boolean(childId)),
      },
    });
    return { session, refreshToken: `${session.id}.${secret}` };
  }

  async rotate(refreshToken: string, ctx: RequestContext): Promise<RotateResult> {
    const parsed = parseRefreshToken(refreshToken);
    if (!parsed) return { ok: false, reason: 'invalid' };

    const session = await this.prisma.session.findUnique({ where: { id: parsed.sessionId } });
    if (!session || session.revokedAt || session.expiresAt <= new Date()) {
      return { ok: false, reason: 'invalid' };
    }

    const presented = sha256(parsed.secret);
    if (!safeEqualHex(presented, session.refreshTokenHash)) {
      await this.revoke(session.id, 'refresh_reuse');
      return { ok: false, reason: 'reused', session };
    }

    // Compare-and-swap on the old hash: two parallel refreshes cannot both win.
    const secret = randomSecret();
    const { count } = await this.prisma.session.updateMany({
      where: { id: session.id, refreshTokenHash: session.refreshTokenHash, revokedAt: null },
      data: {
        refreshTokenHash: sha256(secret),
        lastUsedAt: new Date(),
        ip: ctx.ip,
        userAgent: ctx.userAgent,
        expiresAt: this.expiry(session.childId !== null),
      },
    });
    if (count === 0) {
      await this.revoke(session.id, 'refresh_reuse');
      return { ok: false, reason: 'reused', session };
    }
    return { ok: true, session, refreshToken: `${session.id}.${secret}` };
  }

  /** Revoke the session a refresh token belongs to, if the token is the current one. */
  async revokeByToken(refreshToken: string): Promise<Session | null> {
    const parsed = parseRefreshToken(refreshToken);
    if (!parsed) return null;
    const session = await this.prisma.session.findUnique({ where: { id: parsed.sessionId } });
    if (!session || session.revokedAt) return null;
    if (!safeEqualHex(sha256(parsed.secret), session.refreshTokenHash)) return null;
    await this.revoke(session.id, 'logout');
    return session;
  }

  async revoke(sessionId: string, reason: string): Promise<void> {
    await this.prisma.session.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  async revokeAllForUser(
    userId: string,
    reason: string,
    exceptSessionId?: string,
  ): Promise<number> {
    const { count } = await this.prisma.session.updateMany({
      where: {
        userId,
        revokedAt: null,
        ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}),
      },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
    return count;
  }

  listActive(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { lastUsedAt: 'desc' },
      select: {
        id: true,
        childId: true,
        userAgent: true,
        ip: true,
        createdAt: true,
        lastUsedAt: true,
      },
    });
  }
}

export function invalidRefresh(reason: 'invalid' | 'reused'): UnauthorizedException {
  return reason === 'reused'
    ? new UnauthorizedException(
        problem(AUTH_ERRORS.TOKEN_REUSED, 'This session was ended for your safety. Sign in again.'),
      )
    : new UnauthorizedException(problem(AUTH_ERRORS.INVALID_TOKEN, 'Sign in again.'));
}
