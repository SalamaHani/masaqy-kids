import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { IdentityReport } from '@masaqy/contracts';
import { reportRange } from '@masaqy/nest-common';
import { RequirePermissions } from '../auth/guards';
import { PrismaService } from '../prisma/prisma.service';

const BANDS: [string, number, number][] = [
  ['4-6', 0, 6],
  ['7-9', 7, 9],
  ['10-12', 10, 12],
  ['13-16', 13, 200],
];

/** Accounts for the admin dashboard (§9, ADR 0020): counts only, never names or contacts. */
@Injectable()
export class IdentityReportService {
  constructor(private readonly prisma: PrismaService) {}

  async report(q: { from?: string; to?: string }): Promise<IdentityReport> {
    const { from, to, range } = reportRange(q);
    const inRange = { gte: from, lt: to };
    const withRole = (key: string) => ({ roles: { some: { role: { key } } } });
    const p = this.prisma;
    const [parents, trainers, children, newParents, newChildren, activeParents, years] =
      await Promise.all([
        p.user.count({ where: { status: 'ACTIVE', ...withRole('PARENT') } }),
        p.user.count({ where: { status: 'ACTIVE', ...withRole('TRAINER') } }),
        p.childProfile.count(),
        p.user.count({ where: { createdAt: inRange, ...withRole('PARENT') } }),
        p.childProfile.count({ where: { createdAt: inRange } }),
        p.user.count({ where: { lastLoginAt: inRange, ...withRole('PARENT') } }),
        p.childProfile.groupBy({ by: ['birthYear'], _count: { _all: true } }),
      ]);
    const year = new Date().getUTCFullYear();
    const childrenByAge = BANDS.map(([key, lo, hi]) => ({
      key,
      count: years
        .filter((y) => year - y.birthYear >= lo && year - y.birthYear <= hi)
        .reduce((n, y) => n + y._count._all, 0),
    }));
    return {
      ...range,
      parents,
      trainers,
      children,
      newParents,
      newChildren,
      activeParents,
      childrenByAge,
    };
  }
}

@ApiTags('admin reports')
@ApiBearerAuth()
@RequirePermissions('reports.read')
@Controller('admin/reports')
export class IdentityReportController {
  constructor(private readonly reports: IdentityReportService) {}

  @Get('identity')
  identity(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reports.report({ from, to });
  }
}
