import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { BillingReport } from '@masaqy/contracts';
import { reportRange, RequirePermissions } from '@masaqy/nest-common';
import { PrismaService } from './common';

/** Payment figures for the admin dashboard (§9, ADR 0020): amounts and counts, no parents. */
@Injectable()
export class BillingReportService {
  constructor(private readonly prisma: PrismaService) {}

  async report(q: { from?: string; to?: string }): Promise<BillingReport> {
    const { from, to, range } = reportRange(q);
    const inRange = { gte: from, lt: to };
    const p = this.prisma;
    const [byStatus, paid, refunded, byCourse, awaitingPayment, unconfirmedSeats, stuckEvents] =
      await Promise.all([
        p.order.groupBy({ by: ['status'], where: { createdAt: inRange }, _count: { _all: true } }),
        // money that came in during the period, even if refunded later
        p.order.aggregate({
          where: { paidAt: inRange },
          _sum: { amountHalalas: true },
          _count: { _all: true },
        }),
        p.order.aggregate({ where: { refundedAt: inRange }, _sum: { amountHalalas: true } }),
        p.order.groupBy({
          by: ['courseSlug', 'courseNameAr', 'courseNameEn'],
          where: { paidAt: inRange },
          _sum: { amountHalalas: true },
          _count: { _all: true },
          orderBy: { _sum: { amountHalalas: 'desc' } },
          take: 50,
        }),
        p.order.count({ where: { status: 'PENDING', expiresAt: { gt: new Date() } } }),
        // paid, but the course service has not confirmed the seat yet (needs a look if it stays)
        p.order.count({ where: { status: 'PAID', enrollmentConfirmedAt: null } }),
        p.outboxEvent.count({ where: { publishedAt: null, attempts: { gte: 25 } } }),
      ]);
    return {
      ...range,
      ordersByStatus: byStatus.map((b) => ({ key: b.status, count: b._count._all })),
      revenue: paid._sum.amountHalalas ?? 0,
      paidOrders: paid._count._all,
      refunded: refunded._sum.amountHalalas ?? 0,
      currency: 'SAR',
      byCourse: byCourse.map((c) => ({
        courseSlug: c.courseSlug,
        title: { ar: c.courseNameAr, en: c.courseNameEn },
        orders: c._count._all,
        revenue: c._sum.amountHalalas ?? 0,
      })),
      pending: { awaitingPayment, unconfirmedSeats, stuckEvents },
    };
  }
}

@ApiTags('admin reports')
@ApiBearerAuth()
@RequirePermissions('reports.read', 'payments.read')
@Controller('admin/reports')
export class BillingReportController {
  constructor(private readonly reports: BillingReportService) {}

  @Get('billing')
  billing(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reports.report({ from, to });
  }
}
