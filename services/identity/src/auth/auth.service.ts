import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AUTH_ERRORS, SELF_SIGNUP_ROLE, type Permission } from '@masaqy/contracts';
import { problem } from '@masaqy/nest-common';
import { Prisma } from '../../generated/prisma';
import { AuditService } from '../audit/audit.service';
import { normalizeEmail } from '../common/crypto';
import type { RequestContext } from '../common/request-context';
import { IDENTITY_CONFIG, type IdentityConfig } from '../config';
import { MailService } from '../mail/mail.service';
import {
  accountExistsMail,
  resetPasswordMail,
  verifyEmailMail,
  type MailLocale,
} from '../mail/templates';
import { PrismaService } from '../prisma/prisma.service';
import {
  permissionsOf,
  rolesOf,
  toUserView,
  userWithRoles,
  type UserWithRoles,
} from '../users/user-view';
import type { RegisterDto } from './dto';
import { OneTimeTokenService } from './one-time-token.service';
import { checkPasswordPolicy, PasswordService } from './password.service';
import { invalidRefresh, SessionService } from './session.service';
import { TokenService } from './token.service';

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

const ACCEPTED = { status: 'accepted' } as const;

export function weakPassword(problems: string[]): BadRequestException {
  return new BadRequestException({
    code: AUTH_ERRORS.WEAK_PASSWORD,
    message: problems.map((p) => `password needs ${p}`),
  });
}

const localeOf = (user: { locale: string }): MailLocale => (user.locale === 'en' ? 'en' : 'ar');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly sessions: SessionService,
    private readonly oneTime: OneTimeTokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    @Inject(IDENTITY_CONFIG) private readonly config: IdentityConfig,
  ) {}

  /**
   * Parent self-registration. The answer is the same whether or not the email is taken
   * (no account enumeration): an existing owner gets an "you already have an account" email instead.
   */
  async register(dto: RegisterDto, ctx: RequestContext) {
    const email = normalizeEmail(dto.email);
    const problems = checkPasswordPolicy(dto.password, { email, name: dto.name });
    if (problems.length) throw weakPassword(problems);

    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      const locale = localeOf(existing);
      await this.mail.send(
        email,
        accountExistsMail(
          locale,
          existing.name,
          this.mail.link(locale, '/login'),
          this.mail.link(locale, '/forgot-password'),
        ),
      );
      return ACCEPTED;
    }

    const passwordHash = await this.passwords.hash(dto.password);
    const now = new Date();
    let user;
    try {
      user = await this.prisma.user.create({
        data: {
          email,
          name: dto.name,
          phone: dto.phone,
          passwordHash,
          locale: dto.locale ?? 'ar',
          termsAcceptedAt: now,
          privacyAcceptedAt: now,
          legalVersion: this.config.LEGAL_VERSION,
          roles: { create: { role: { connect: { key: SELF_SIGNUP_ROLE } } } },
        },
      });
    } catch (err) {
      // a parallel registration with the same email won the race: same neutral answer
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')
        return ACCEPTED;
      throw err;
    }

    await this.audit.record(
      { action: 'user.registered', actorId: user.id, targetType: 'user', targetId: user.id },
      ctx,
    );
    await this.sendVerification(user);
    return ACCEPTED;
  }

  private async sendVerification(user: {
    id: string;
    email: string;
    name: string;
    locale: string;
  }) {
    const token = await this.oneTime.issue(user.id, 'EMAIL_VERIFY');
    const locale = localeOf(user);
    await this.mail.send(
      user.email,
      verifyEmailMail(locale, user.name, this.mail.link(locale, '/verify-email', { token })),
    );
  }

  async verifyEmail(token: string, ctx: RequestContext) {
    const record = await this.oneTime.peek(token, ['EMAIL_VERIFY']);
    if (!record || !(await this.oneTime.consume(record.id))) {
      throw new BadRequestException(
        problem(AUTH_ERRORS.INVALID_TOKEN, 'This link is invalid or expired. Ask for a new one.'),
      );
    }
    if (!record.user.emailVerifiedAt) {
      await this.prisma.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date() },
      });
      await this.audit.record(
        {
          action: 'user.email_verified',
          actorId: record.userId,
          targetType: 'user',
          targetId: record.userId,
        },
        ctx,
      );
    }
    return { status: 'verified' as const };
  }

  async resendVerification(emailInput: string) {
    const email = normalizeEmail(emailInput);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (
      user &&
      user.status === 'ACTIVE' &&
      !user.emailVerifiedAt &&
      user.passwordHash &&
      !(await this.oneTime.issuedRecently(user.id, 'EMAIL_VERIFY', 60))
    ) {
      await this.sendVerification(user);
    }
    return ACCEPTED;
  }

  async login(emailInput: string, password: string, ctx: RequestContext) {
    const email = normalizeEmail(emailInput);
    const user = await this.prisma.user.findUnique({ where: { email }, include: userWithRoles });

    if (!user) {
      await this.passwords.burnTime(password);
      await this.audit.record(
        { action: 'auth.login_failed', metadata: { reason: 'unknown_email' } },
        ctx,
      );
      throw this.invalidCredentials();
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      await this.passwords.burnTime(password);
      throw this.locked(user.lockedUntil);
    }

    const ok = await this.passwords.verify(user.passwordHash, password);
    if (!ok) {
      await this.registerFailure(user.id, ctx);
      throw this.invalidCredentials();
    }

    if (user.status === 'DISABLED') {
      throw new ForbiddenException(
        problem(AUTH_ERRORS.ACCOUNT_DISABLED, 'This account is disabled. Contact support.'),
      );
    }
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException(
        problem(
          AUTH_ERRORS.EMAIL_NOT_VERIFIED,
          'Activate your account from the email we sent you.',
        ),
      );
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    const result = await this.issueSession(user, ctx);
    await this.audit.record(
      { action: 'auth.login', actorId: user.id, targetType: 'session', targetId: result.sessionId },
      ctx,
    );
    return result.body;
  }

  /** Counts a wrong password atomically; locks the account after MAX_FAILED_LOGINS. */
  private async registerFailure(userId: string, ctx: RequestContext) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLoginAttempts: { increment: 1 } },
      select: { failedLoginAttempts: true },
    });
    await this.audit.record(
      {
        action: 'auth.login_failed',
        actorId: null,
        targetType: 'user',
        targetId: userId,
        metadata: { reason: 'bad_password' },
      },
      ctx,
    );
    if (updated.failedLoginAttempts >= MAX_FAILED_LOGINS) {
      const until = new Date(Date.now() + LOCK_MINUTES * 60_000);
      await this.prisma.user.update({
        where: { id: userId },
        data: { lockedUntil: until, failedLoginAttempts: 0 },
      });
      await this.audit.record(
        {
          action: 'auth.locked',
          targetType: 'user',
          targetId: userId,
          metadata: { minutes: LOCK_MINUTES },
        },
        ctx,
      );
    }
  }

  private async issueSession(user: UserWithRoles, ctx: RequestContext) {
    const { session, refreshToken } = await this.sessions.create(user.id, ctx);
    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      roles: rolesOf(user),
      perms: permissionsOf(user) as Permission[],
      sid: session.id,
      scope: 'user',
    });
    return {
      sessionId: session.id,
      body: {
        accessToken,
        refreshToken,
        tokenType: 'Bearer' as const,
        expiresIn: this.tokens.accessTtlSeconds,
        user: toUserView(user),
      },
    };
  }

  async refresh(refreshToken: string, ctx: RequestContext) {
    const result = await this.sessions.rotate(refreshToken, ctx);
    if (!result.ok) {
      if (result.reason === 'reused' && result.session) {
        await this.audit.record(
          {
            action: 'auth.refresh_reuse',
            actorId: result.session.userId,
            targetType: 'session',
            targetId: result.session.id,
          },
          ctx,
        );
      }
      throw invalidRefresh(result.reason);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: result.session.userId },
      include: userWithRoles,
    });
    if (!user || user.status !== 'ACTIVE') {
      await this.sessions.revoke(result.session.id, 'user_disabled');
      throw invalidRefresh('invalid');
    }

    // a child session: the child must still exist and the parent must still be a parent
    if (result.session.childId) {
      const child = await this.prisma.childProfile.findUnique({
        where: { id: result.session.childId },
      });
      if (!child || child.parentId !== user.id || !rolesOf(user).includes('PARENT')) {
        await this.sessions.revoke(result.session.id, 'child_unavailable');
        throw invalidRefresh('invalid');
      }
      return {
        accessToken: await this.tokens.signChildAccessToken(child, result.session.id),
        refreshToken: result.refreshToken,
        tokenType: 'Bearer' as const,
        expiresIn: this.tokens.accessTtlSeconds,
      };
    }

    // roles/permissions are re-read on every refresh, so role changes apply within one access-token lifetime
    const accessToken = await this.tokens.signAccessToken({
      sub: user.id,
      roles: rolesOf(user),
      perms: permissionsOf(user) as Permission[],
      sid: result.session.id,
      scope: 'user',
    });
    return {
      accessToken,
      refreshToken: result.refreshToken,
      tokenType: 'Bearer' as const,
      expiresIn: this.tokens.accessTtlSeconds,
    };
  }

  async logout(refreshToken: string, ctx: RequestContext): Promise<void> {
    const session = await this.sessions.revokeByToken(refreshToken);
    if (session) {
      await this.audit.record(
        {
          action: 'auth.logout',
          actorId: session.userId,
          targetType: 'session',
          targetId: session.id,
        },
        ctx,
      );
    }
  }

  async forgotPassword(emailInput: string, ctx: RequestContext) {
    const email = normalizeEmail(emailInput);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (
      user &&
      user.status === 'ACTIVE' &&
      !(await this.oneTime.issuedRecently(user.id, 'PASSWORD_RESET', 60))
    ) {
      const token = await this.oneTime.issue(user.id, 'PASSWORD_RESET');
      const locale = localeOf(user);
      await this.mail.send(
        user.email,
        resetPasswordMail(locale, user.name, this.mail.link(locale, '/reset-password', { token })),
      );
      await this.audit.record(
        {
          action: 'auth.password_reset_requested',
          actorId: user.id,
          targetType: 'user',
          targetId: user.id,
        },
        ctx,
      );
    }
    return ACCEPTED;
  }

  /** Completes a password reset OR a staff invitation (both prove ownership of the inbox). */
  async resetPassword(token: string, password: string, ctx: RequestContext) {
    const record = await this.oneTime.peek(token, ['PASSWORD_RESET', 'STAFF_INVITE']);
    if (!record) {
      throw new BadRequestException(
        problem(AUTH_ERRORS.INVALID_TOKEN, 'This link is invalid or expired. Ask for a new one.'),
      );
    }
    // check the password BEFORE using the link, so a rejected password does not burn it
    const problems = checkPasswordPolicy(password, {
      email: record.user.email,
      name: record.user.name,
    });
    if (problems.length) throw weakPassword(problems);
    if (!(await this.oneTime.consume(record.id))) {
      throw new BadRequestException(
        problem(AUTH_ERRORS.INVALID_TOKEN, 'This link is invalid or expired. Ask for a new one.'),
      );
    }

    await this.prisma.user.update({
      where: { id: record.userId },
      data: {
        passwordHash: await this.passwords.hash(password),
        emailVerifiedAt: record.user.emailVerifiedAt ?? new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    const ended = await this.sessions.revokeAllForUser(record.userId, 'password_reset');
    await this.audit.record(
      {
        action: 'auth.password_reset',
        actorId: record.userId,
        targetType: 'user',
        targetId: record.userId,
        metadata: { via: record.purpose, sessionsEnded: ended },
      },
      ctx,
    );
    return { status: 'password_updated' as const };
  }

  async changePassword(
    userId: string,
    sessionId: string,
    current: string,
    next: string,
    ctx: RequestContext,
  ) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await this.passwords.verify(user.passwordHash, current))) {
      throw new BadRequestException(
        problem(AUTH_ERRORS.INVALID_CREDENTIALS, 'Your current password is wrong.'),
      );
    }
    const problems = checkPasswordPolicy(next, { email: user.email, name: user.name });
    if (problems.length) throw weakPassword(problems);

    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await this.passwords.hash(next) },
    });
    // keep this device signed in, sign out every other one
    const ended = await this.sessions.revokeAllForUser(userId, 'password_changed', sessionId);
    await this.audit.record(
      {
        action: 'auth.password_changed',
        actorId: userId,
        targetType: 'user',
        targetId: userId,
        metadata: { sessionsEnded: ended },
      },
      ctx,
    );
    return { status: 'password_updated' as const };
  }

  private invalidCredentials() {
    return new UnauthorizedException(
      problem(AUTH_ERRORS.INVALID_CREDENTIALS, 'Wrong email or password.'),
    );
  }

  private locked(until: Date) {
    return new ForbiddenException({
      code: AUTH_ERRORS.ACCOUNT_LOCKED,
      message: `Too many attempts. Try again after ${until.toISOString()} or reset your password.`,
    });
  }
}
