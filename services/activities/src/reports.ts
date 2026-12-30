import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { ActivitiesReport } from '@masaqy/contracts';
import { reportRange, RequirePermissions } from '@masaqy/nest-common';
import { Prisma } from '../generated/prisma';
import { PrismaService } from './common';

/** Smart Center use for the admin dashboard (§9, ADR 0020): totals per app, never per child. */
@Injectable()
export class ActivitiesReportService {
  constructor(private readonly prisma: PrismaService) {}

  async report(q: { from?: string; to?: string }): Promise<ActivitiesReport> {
    const { from, to, range } = reportRange(q);
    const inRange = { gte: from, lt: to };
    const [byActivity, totals, artworksSaved, resultsDone] = await Promise.all([
      this.prisma.$queryRaw<
        { slug: string; sessions: number; seconds: number; children: number }[]
      >(Prisma.sql`
        SELECT activity AS slug, count(*)::int AS sessions,
               coalesce(sum("durationSec"), 0)::int AS seconds,
               count(DISTINCT "childId")::int AS children
          FROM "ActivitySession"
         WHERE "startedAt" >= ${from} AND "startedAt" < ${to}
         GROUP BY activity
         ORDER BY sessions DESC`),
      this.prisma.$queryRaw<{ children: number }[]>(Prisma.sql`
        SELECT count(DISTINCT "childId")::int AS children
          FROM "ActivitySession"
         WHERE "startedAt" >= ${from} AND "startedAt" < ${to}`),
      this.prisma.artwork.count({ where: { createdAt: inRange } }),
      this.prisma.activityResult.count({ where: { firstCompletedAt: inRange } }),
    ]);
    return {
      ...range,
      sessions: byActivity.reduce((n, a) => n + a.sessions, 0),
      minutes: Math.round(byActivity.reduce((n, a) => n + a.seconds, 0) / 60),
      children: totals[0]?.children ?? 0,
      byActivity: byActivity.map((a) => ({
        slug: a.slug,
        sessions: a.sessions,
        minutes: Math.round(a.seconds / 60),
        children: a.children,
      })),
      artworksSaved,
      resultsDone,
    };
  }
}

@ApiTags('admin reports')
@ApiBearerAuth()
@RequirePermissions('reports.read')
@Controller('admin/reports')
export class ActivitiesReportController {
  constructor(private readonly reports: ActivitiesReportService) {}

  @Get('activities')
  activities(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reports.report({ from, to });
  }
}
