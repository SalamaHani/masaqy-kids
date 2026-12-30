import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { MembershipLookup, UpcomingSession } from '@masaqy/contracts';
import { InternalKeyGuard, Public } from '@masaqy/nest-common';
import { PrismaService } from '../common';

const IN_GROUP = { status: { in: ['ACTIVE' as const] } };

/**
 * Sessions starting in a time window, with who to remind (Step 17, ADR 0017). Called only by
 * the notifications service: not in the gateway's route table, guarded by INTERNAL_API_KEY.
 * Returns parent ids and the children's display names, never contact details.
 */
@ApiExcludeController()
@Public()
@UseGuards(InternalKeyGuard)
@Controller('internal/sessions')
export class InternalSessionsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('upcoming')
  async upcoming(
    @Query('from') from?: string,
    @Query('to') to?: string,
  ): Promise<UpcomingSession[]> {
    const start = new Date(from ?? '');
    const end = new Date(to ?? '');
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start)
      throw new BadRequestException('from and to must be ISO times, from before to.');
    if (end.getTime() - start.getTime() > 48 * 3600_000)
      throw new BadRequestException('The window is at most 48 hours.');
    const sessions = await this.prisma.cohortSession.findMany({
      where: { startsAt: { gte: start, lt: end }, cohort: { status: 'ACTIVE' } },
      orderBy: { startsAt: 'asc' },
      take: 500,
      include: {
        cohort: {
          select: {
            locationAr: true,
            locationEn: true,
            course: { select: { nameAr: true, nameEn: true } },
            enrollments: {
              where: IN_GROUP,
              select: { id: true, parentId: true, childName: true },
            },
          },
        },
      },
    });
    return sessions
      .filter((s) => s.cohort.enrollments.length)
      .map((s) => ({
        sessionId: s.id,
        startsAt: s.startsAt.toISOString(),
        minutes: s.minutes,
        courseName: { ar: s.cohort.course.nameAr, en: s.cohort.course.nameEn },
        location: {
          ar: s.cohort.locationAr,
          en: s.cohort.locationEn || s.cohort.locationAr,
        },
        attendees: s.cohort.enrollments.map((e) => ({
          enrollmentId: e.id,
          parentId: e.parentId,
          childName: e.childName,
        })),
      }));
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Which children have a place in a group (ACTIVE or COMPLETED enrollment): the academy's members,
 * who may use members-only Smart Center content (Step 18, ADR 0018). Internal only.
 */
@ApiExcludeController()
@Public()
@UseGuards(InternalKeyGuard)
@Controller('internal/children')
export class InternalMembershipController {
  constructor(private readonly prisma: PrismaService) {}

  @Post('membership')
  @HttpCode(200)
  async membership(@Body() body: { ids?: unknown }): Promise<MembershipLookup> {
    const ids = body?.ids;
    if (
      !Array.isArray(ids) ||
      ids.length > 200 ||
      !ids.every((x) => typeof x === 'string' && UUID.test(x))
    )
      throw new BadRequestException('ids must be up to 200 UUIDs.');
    if (!ids.length) return { members: [] };
    const rows = await this.prisma.enrollment.findMany({
      where: { childId: { in: ids as string[] }, status: { in: ['ACTIVE', 'COMPLETED'] } },
      distinct: ['childId'],
      select: { childId: true },
    });
    return { members: rows.map((r) => r.childId) };
  }
}
