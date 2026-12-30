import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ageGroupOf,
  AUTH_ERRORS,
  CONSENT_TYPES,
  MAX_CHILD_AGE,
  MAX_CHILDREN_PER_PARENT,
  MIN_CHILD_AGE,
  type ConsentType,
  type PinPicture,
} from '@masaqy/contracts';
import { problem } from '@masaqy/nest-common';
import { Prisma, type ChildProfile } from '../../generated/prisma';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../auth/password.service';
import { SessionService } from '../auth/session.service';
import { TokenService } from '../auth/token.service';
import type { RequestContext } from '../common/request-context';
import { IDENTITY_CONFIG, type IdentityConfig } from '../config';
import { PrismaService } from '../prisma/prisma.service';
import type { ConsentsDto, CreateChildDto, UpdateChildDto } from './children.dto';
import { makeUsername } from './usernames';

export const MAX_FAILED_PINS = 5;
export const PIN_LOCK_MINUTES = 15;

const pinString = (pin: PinPicture[]) => pin.join('-');

/** What a parent sees about their child. Never the PIN hash or lock counters. */
export function toChildView(child: ChildProfile) {
  return {
    id: child.id,
    displayName: child.displayName,
    certificateName: child.certificateName,
    birthYear: child.birthYear,
    ageGroup: ageGroupOf(child.birthYear),
    schoolGrade: child.schoolGrade,
    interests: child.interests,
    avatar: child.avatar,
    username: child.username,
    hasPin: child.pinHash !== null,
    createdAt: child.createdAt,
    lastLoginAt: child.lastLoginAt,
  };
}

/** What a child sees about themselves: no parent data, no account settings. */
export function toChildSelfView(child: ChildProfile) {
  return {
    id: child.id,
    displayName: child.displayName,
    avatar: child.avatar,
    ageGroup: ageGroupOf(child.birthYear),
    interests: child.interests,
  };
}

@Injectable()
export class ChildrenService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    @Inject(IDENTITY_CONFIG) private readonly config: IdentityConfig,
  ) {}

  private assertAge(birthYear: number) {
    if (!ageGroupOf(birthYear)) {
      throw new BadRequestException(
        `The academy serves children aged ${MIN_CHILD_AGE} to ${MAX_CHILD_AGE}. Check the birth year.`,
      );
    }
  }

  /** Ownership check: a child that is not yours does not exist (404, not 403). */
  private async owned(parentId: string, childId: string): Promise<ChildProfile> {
    const child = await this.prisma.childProfile.findFirst({ where: { id: childId, parentId } });
    if (!child) throw new NotFoundException('Child not found.');
    return child;
  }

  /** Staff view for enrollment: only what is needed to pick the right child. */
  async listForStaff(parentId: string) {
    const rows = await this.prisma.childProfile.findMany({
      where: { parentId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, displayName: true, birthYear: true },
    });
    return rows.map((c) => ({ ...c, ageGroup: ageGroupOf(c.birthYear) }));
  }

  async list(parentId: string) {
    const rows = await this.prisma.childProfile.findMany({
      where: { parentId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(toChildView);
  }

  async get(parentId: string, childId: string) {
    return toChildView(await this.owned(parentId, childId));
  }

  async create(parentId: string, dto: CreateChildDto, ctx: RequestContext) {
    this.assertAge(dto.birthYear);
    const count = await this.prisma.childProfile.count({ where: { parentId } });
    if (count >= MAX_CHILDREN_PER_PARENT) {
      throw new BadRequestException(
        `A parent account can hold up to ${MAX_CHILDREN_PER_PARENT} children.`,
      );
    }

    for (let attempt = 0; attempt < 15; attempt++) {
      try {
        const child = await this.prisma.childProfile.create({
          data: {
            parentId,
            displayName: dto.displayName,
            birthYear: dto.birthYear,
            schoolGrade: dto.schoolGrade ?? null,
            interests: dto.interests,
            avatar: dto.avatar,
            username: makeUsername(attempt),
          },
        });
        await this.audit.record(
          { action: 'child.created', actorId: parentId, targetType: 'child', targetId: child.id },
          ctx,
        );
        return toChildView(child);
      } catch (err) {
        // username collision: try another one
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') continue;
        throw err;
      }
    }
    throw new Error('could not generate a unique child username');
  }

  async update(parentId: string, childId: string, dto: UpdateChildDto, ctx: RequestContext) {
    await this.owned(parentId, childId);
    if (dto.birthYear !== undefined) this.assertAge(dto.birthYear);
    const child = await this.prisma.childProfile.update({ where: { id: childId }, data: dto });
    await this.audit.record(
      {
        action: 'child.updated',
        actorId: parentId,
        targetType: 'child',
        targetId: childId,
        metadata: { fields: Object.keys(dto) },
      },
      ctx,
    );
    return toChildView(child);
  }

  /**
   * Deletes the profile, its consent history and its sessions (right to erasure).
   * Learning records in other services are removed through the deletion flow in Step 20.
   */
  async remove(parentId: string, childId: string, ctx: RequestContext) {
    await this.owned(parentId, childId);
    await this.prisma.childProfile.delete({ where: { id: childId } });
    await this.audit.record(
      { action: 'child.deleted', actorId: parentId, targetType: 'child', targetId: childId },
      ctx,
    );
  }

  // ---------- picture PIN ----------

  async setPin(parentId: string, childId: string, pin: PinPicture[], ctx: RequestContext) {
    await this.owned(parentId, childId);
    await this.prisma.childProfile.update({
      where: { id: childId },
      data: {
        pinHash: await this.passwords.hash(pinString(pin)),
        failedPinAttempts: 0,
        lockedUntil: null,
      },
    });
    // anyone who knew the old PIN is signed out
    await this.revokeChildSessions(childId, 'pin_changed');
    await this.audit.record(
      { action: 'child.pin_set', actorId: parentId, targetType: 'child', targetId: childId },
      ctx,
    );
  }

  async removePin(parentId: string, childId: string, ctx: RequestContext) {
    await this.owned(parentId, childId);
    await this.prisma.childProfile.update({ where: { id: childId }, data: { pinHash: null } });
    await this.revokeChildSessions(childId, 'pin_removed');
    await this.audit.record(
      { action: 'child.pin_removed', actorId: parentId, targetType: 'child', targetId: childId },
      ctx,
    );
  }

  private async revokeChildSessions(childId: string, reason: string) {
    await this.prisma.session.updateMany({
      where: { childId, revokedAt: null },
      data: { revokedAt: new Date(), revokedReason: reason },
    });
  }

  // ---------- consents ----------

  private async currentConsents(childId: string): Promise<Record<ConsentType, boolean>> {
    const latest = await this.prisma.consentRecord.findMany({
      where: { childId },
      orderBy: { createdAt: 'desc' },
      distinct: ['type'],
    });
    const state = Object.fromEntries(CONSENT_TYPES.map((t) => [t, false])) as Record<
      ConsentType,
      boolean
    >;
    for (const row of latest) state[row.type] = row.granted;
    return state;
  }

  async consents(parentId: string, childId: string) {
    await this.owned(parentId, childId);
    const history = await this.prisma.consentRecord.findMany({
      where: { childId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { type: true, granted: true, policyVersion: true, createdAt: true },
    });
    return { current: await this.currentConsents(childId), history };
  }

  /** Records only real changes. Nothing is published unless the latest record for that type says yes. */
  async setConsents(parentId: string, childId: string, dto: ConsentsDto, ctx: RequestContext) {
    await this.owned(parentId, childId);
    const current = await this.currentConsents(childId);
    const changes = CONSENT_TYPES.filter((t) => dto[t] !== undefined && dto[t] !== current[t]);
    if (changes.length) {
      await this.prisma.consentRecord.createMany({
        data: changes.map((type) => ({
          childId,
          type,
          granted: dto[type]!,
          actorId: parentId,
          policyVersion: this.config.LEGAL_VERSION,
        })),
      });
      await this.audit.record(
        {
          action: 'consent.changed',
          actorId: parentId,
          targetType: 'child',
          targetId: childId,
          metadata: Object.fromEntries(changes.map((t) => [t, dto[t]!])),
        },
        ctx,
      );
      // Step 15: a revoked publishing consent also unpublishes the child's gallery items (event consent.revoked).
    }
    return this.consents(parentId, childId);
  }

  // ---------- child sessions ----------

  private async childTokens(child: ChildProfile, ctx: RequestContext) {
    const { session, refreshToken } = await this.sessions.create(child.parentId, ctx, child.id);
    return {
      accessToken: await this.tokens.signChildAccessToken(child, session.id),
      refreshToken,
      tokenType: 'Bearer' as const,
      expiresIn: this.tokens.accessTtlSeconds,
      child: toChildSelfView(child),
    };
  }

  /** "Open kids space on this device": the signed-in parent starts a session for their child. */
  async openKidsSession(parentId: string, childId: string, ctx: RequestContext) {
    const child = await this.owned(parentId, childId);
    const result = await this.childTokens(child, ctx);
    await this.audit.record(
      {
        action: 'auth.child_session_opened',
        actorId: parentId,
        targetType: 'child',
        targetId: childId,
      },
      ctx,
    );
    return result;
  }

  /** A child signs in with their username and picture PIN. */
  async childLogin(username: string, pin: PinPicture[], ctx: RequestContext) {
    const secret = pinString(pin);
    const child = await this.prisma.childProfile.findUnique({
      where: { username },
      include: { parent: { select: { status: true } } },
    });
    if (!child) {
      await this.passwords.burnTime(secret);
      await this.audit.record(
        { action: 'auth.child_login_failed', metadata: { reason: 'unknown_username' } },
        ctx,
      );
      throw new UnauthorizedException(
        problem(AUTH_ERRORS.INVALID_CREDENTIALS, 'Wrong name or pictures.'),
      );
    }
    if (child.lockedUntil && child.lockedUntil > new Date()) {
      await this.passwords.burnTime(secret);
      throw new ForbiddenException(
        problem(AUTH_ERRORS.ACCOUNT_LOCKED, 'Too many tries. Ask your parent for help.'),
      );
    }
    if (!child.pinHash) {
      throw new ForbiddenException(
        problem(AUTH_ERRORS.PIN_NOT_SET, 'Ask your parent to open the kids space.'),
      );
    }
    if (child.parent.status !== 'ACTIVE') {
      throw new ForbiddenException(
        problem(AUTH_ERRORS.ACCOUNT_DISABLED, 'This account is not active.'),
      );
    }

    if (!(await this.passwords.verify(child.pinHash, secret))) {
      const updated = await this.prisma.childProfile.update({
        where: { id: child.id },
        data: { failedPinAttempts: { increment: 1 } },
        select: { failedPinAttempts: true },
      });
      await this.audit.record(
        {
          action: 'auth.child_login_failed',
          targetType: 'child',
          targetId: child.id,
          metadata: { reason: 'bad_pin' },
        },
        ctx,
      );
      if (updated.failedPinAttempts >= MAX_FAILED_PINS) {
        await this.prisma.childProfile.update({
          where: { id: child.id },
          data: {
            lockedUntil: new Date(Date.now() + PIN_LOCK_MINUTES * 60_000),
            failedPinAttempts: 0,
          },
        });
        await this.audit.record(
          { action: 'auth.locked', targetType: 'child', targetId: child.id },
          ctx,
        );
      }
      throw new UnauthorizedException(
        problem(AUTH_ERRORS.INVALID_CREDENTIALS, 'Wrong name or pictures.'),
      );
    }

    const fresh = await this.prisma.childProfile.update({
      where: { id: child.id },
      data: { failedPinAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
    });
    const result = await this.childTokens(fresh, ctx);
    await this.audit.record(
      {
        action: 'auth.child_login',
        actorId: child.parentId,
        targetType: 'child',
        targetId: child.id,
      },
      ctx,
    );
    return result;
  }

  async childMe(childId: string) {
    const child = await this.prisma.childProfile.findUnique({ where: { id: childId } });
    if (!child) throw new NotFoundException('Not found.');
    return toChildSelfView(child);
  }
}
