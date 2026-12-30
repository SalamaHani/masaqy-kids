import { Injectable } from '@nestjs/common';
import type { TokenPurpose } from '../../generated/prisma';
import { randomSecret, sha256 } from '../common/crypto';
import { PrismaService } from '../prisma/prisma.service';

export const TOKEN_TTL_MINUTES: Record<TokenPurpose, number> = {
  EMAIL_VERIFY: 24 * 60,
  PASSWORD_RESET: 30,
  STAFF_INVITE: 72 * 60,
};

/** Single-use tokens for email links. Only a hash is stored; the raw token lives in the email. */
@Injectable()
export class OneTimeTokenService {
  constructor(private readonly prisma: PrismaService) {}

  /** Issues a new token and cancels older unused ones of the same purpose. */
  async issue(userId: string, purpose: TokenPurpose): Promise<string> {
    const token = randomSecret();
    await this.prisma.$transaction([
      this.prisma.oneTimeToken.updateMany({
        where: { userId, purpose, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.oneTimeToken.create({
        data: {
          userId,
          purpose,
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + TOKEN_TTL_MINUTES[purpose] * 60_000),
        },
      }),
    ]);
    return token;
  }

  /** Finds a valid token without using it (so a rejected password does not burn the link). */
  async peek(token: string, purposes: TokenPurpose[]) {
    if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
    return this.prisma.oneTimeToken.findFirst({
      where: {
        tokenHash: sha256(token),
        purpose: { in: purposes },
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      include: { user: true },
    });
  }

  /** Marks the token used. Atomic: returns false if it was used or expired in the meantime. */
  async consume(id: string): Promise<boolean> {
    const { count } = await this.prisma.oneTimeToken.updateMany({
      where: { id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    return count === 1;
  }

  /** True if a token of this purpose was issued in the last `seconds` (resend throttling). */
  async issuedRecently(userId: string, purpose: TokenPurpose, seconds: number): Promise<boolean> {
    const recent = await this.prisma.oneTimeToken.findFirst({
      where: { userId, purpose, createdAt: { gt: new Date(Date.now() - seconds * 1000) } },
      select: { id: true },
    });
    return recent !== null;
  }
}
