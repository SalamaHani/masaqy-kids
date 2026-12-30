import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { NotificationsReport } from '@masaqy/contracts';
import { reportRange, RequirePermissions } from '@masaqy/nest-common';
import { PrismaService } from './common';

/** Delivery health for the admin dashboard (ADR 0020): failed emails are an alert. */
@Injectable()
export class NotificationsReportService {
  constructor(private readonly prisma: PrismaService) {}

  async report(q: { from?: string; to?: string }): Promise<NotificationsReport> {
    const { from, to, range } = reportRange(q);
    const inRange = { gte: from, lt: to };
    const [byStatus, inAppCreated] = await Promise.all([
      this.prisma.emailDelivery.groupBy({
        by: ['status'],
        where: { createdAt: inRange },
        _count: { _all: true },
      }),
      this.prisma.notification.count({ where: { createdAt: inRange } }),
    ]);
    const n = (s: string) => byStatus.find((b) => b.status === s)?._count._all ?? 0;
    return {
      ...range,
      emailsSent: n('SENT'),
      emailsFailed: n('FAILED'),
      emailsPending: n('PENDING'),
      inAppCreated,
    };
  }
}

@ApiTags('admin reports')
@ApiBearerAuth()
@RequirePermissions('reports.read')
@Controller('admin/reports')
export class NotificationsReportController {
  constructor(private readonly reports: NotificationsReportService) {}

  @Get('notifications')
  notifications(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reports.report({ from, to });
  }
}
