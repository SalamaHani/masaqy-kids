import { BadRequestException, Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import {
  CONSENT_TYPES,
  type ChildLookup,
  type ConsentType,
  type UserContact,
} from '@masaqy/contracts';
import { InternalKeyGuard, Public } from '@masaqy/nest-common';
import { PrismaService } from '../prisma/prisma.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Service-to-service reads (ADR 0015). Not in the gateway's route table, so unreachable from
 * outside; the shared key is a second lock. Returns only what other services need to respect a
 * parent's choices: the child's names and current consents. No parent contact data.
 */
@ApiExcludeController()
@Public()
@UseGuards(InternalKeyGuard)
@Controller('internal')
export class InternalController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('children/lookup')
  @HttpCode(200)
  async lookup(@Body() body: { ids?: unknown }): Promise<ChildLookup[]> {
    const ids = body?.ids;
    if (
      !Array.isArray(ids) ||
      ids.length > 200 ||
      !ids.every((x) => typeof x === 'string' && UUID.test(x))
    )
      throw new BadRequestException('ids must be up to 200 UUIDs.');
    if (!ids.length) return [];
    const [children, latest] = await Promise.all([
      this.prisma.childProfile.findMany({
        where: { id: { in: ids as string[] } },
        select: {
          id: true,
          parentId: true,
          displayName: true,
          certificateName: true,
          birthYear: true,
        },
      }),
      // the newest record per (child, type) is the current decision
      this.prisma.consentRecord.findMany({
        where: { childId: { in: ids as string[] } },
        orderBy: { createdAt: 'desc' },
        distinct: ['childId', 'type'],
        select: { childId: true, type: true, granted: true },
      }),
    ]);
    return children.map((c) => {
      const consents = Object.fromEntries(CONSENT_TYPES.map((t) => [t, false])) as Record<
        ConsentType,
        boolean
      >;
      for (const r of latest) if (r.childId === c.id) consents[r.type] = r.granted;
      return {
        id: c.id,
        parentId: c.parentId,
        displayName: c.displayName,
        birthYear: c.birthYear,
        certificateName: c.certificateName || c.displayName,
        consents,
      };
    });
  }

  /**
   * Addresses for the notifications service (Step 17, ADR 0017): it never receives contact
   * details in events, it asks here at sending time, so a changed email or language is used.
   */
  @Post('users/lookup')
  @HttpCode(200)
  async users(@Body() body: { ids?: unknown }): Promise<UserContact[]> {
    const ids = body?.ids;
    if (
      !Array.isArray(ids) ||
      ids.length > 200 ||
      !ids.every((x) => typeof x === 'string' && UUID.test(x))
    )
      throw new BadRequestException('ids must be up to 200 UUIDs.');
    if (!ids.length) return [];
    const users = await this.prisma.user.findMany({
      where: { id: { in: ids as string[] } },
      select: { id: true, email: true, name: true, locale: true, status: true },
    });
    return users.map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      locale: u.locale === 'en' ? 'en' : 'ar',
      active: u.status === 'ACTIVE',
    }));
  }
}
