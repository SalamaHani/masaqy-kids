import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CourseRow, LmsReport } from '@masaqy/contracts';
import { reportRange, RequirePermissions } from '@masaqy/nest-common';
import { Prisma } from '../../generated/prisma';
import { PrismaService } from '../common';

/** outbox rows the relay gave up on (same limit as events.ts) */
const STUCK_ATTEMPTS = 25;

/**
 * Courses, learning and operations figures for the admin dashboard (§9, ADR 0020).
 * Counts only: no child names or contact details leave this report.
 */
@Injectable()
export class LmsReportService {
  constructor(private readonly prisma: PrismaService) {}

  async report(q: { from?: string; to?: string }): Promise<LmsReport> {
    const { from, to, range } = reportRange(q);
    const inRange = { gte: from, lt: to };
    const p = this.prisma;
    const [
      programs,
      coursesPublished,
      cohortsRunning,
      byStatus,
      courses,
      progress,
      attendance,
      certificatesIssued,
      lessonsCompleted,
      projectsToReview,
      submissionsToReview,
      newMessages,
      newPartnerships,
      openTickets,
      stuckEvents,
    ] = await Promise.all([
      p.program.count({ where: { published: true } }),
      p.course.count({ where: { published: true } }),
      p.cohort.count({ where: { status: 'ACTIVE', startsAt: { lt: to }, endsAt: { gte: from } } }),
      p.enrollment.groupBy({
        by: ['status'],
        where: { createdAt: inRange },
        _count: { _all: true },
      }),
      p.$queryRaw<
        {
          courseId: string;
          nameAr: string;
          nameEn: string;
          enrollments: number;
          active: number;
          completed: number;
        }[]
      >(Prisma.sql`
        SELECT c.id AS "courseId", c."nameAr", c."nameEn",
               count(e.id)::int AS enrollments,
               (count(e.id) FILTER (WHERE e.status = 'ACTIVE'))::int AS active,
               (count(e.id) FILTER (WHERE e.status = 'COMPLETED'))::int AS completed
          FROM "Enrollment" e
          JOIN "Cohort" co ON co.id = e."cohortId"
          JOIN "Course" c ON c.id = co."courseId"
         WHERE e."createdAt" >= ${from} AND e."createdAt" < ${to}
         GROUP BY c.id
         ORDER BY enrollments DESC
         LIMIT 50`),
      // the share of a course's lessons each current learner has finished, averaged per course
      p.$queryRaw<{ courseId: string; progress: number }[]>(Prisma.sql`
        WITH lessons AS (
          SELECT m."courseId", count(*)::int AS n
            FROM "Lesson" l JOIN "CourseModule" m ON m.id = l."moduleId"
           GROUP BY m."courseId"
        ), learners AS (
          SELECT co."courseId", e.id,
                 (count(lp.id) FILTER (WHERE lp.status = 'COMPLETED'))::int AS done
            FROM "Enrollment" e
            JOIN "Cohort" co ON co.id = e."cohortId"
            LEFT JOIN "LessonProgress" lp ON lp."enrollmentId" = e.id
           WHERE e.status IN ('ACTIVE', 'COMPLETED')
           GROUP BY co."courseId", e.id
        )
        SELECT learners."courseId", round(avg(LEAST(100, 100.0 * done / lessons.n)))::int AS progress
          FROM learners JOIN lessons ON lessons."courseId" = learners."courseId"
         WHERE lessons.n > 0
         GROUP BY learners."courseId"`),
      p.attendance.groupBy({
        by: ['status'],
        where: { session: { startsAt: inRange } },
        _count: { _all: true },
      }),
      p.certificate.count({ where: { issuedAt: inRange, revokedAt: null } }),
      p.lessonProgress.count({ where: { status: 'COMPLETED', completedAt: inRange } }),
      p.project.count({ where: { status: 'SUBMITTED' } }),
      p.submission.count({ where: { status: 'SUBMITTED' } }),
      p.contactMessage.count({ where: { status: 'NEW' } }),
      p.partnershipRequest.count({ where: { status: 'NEW' } }),
      p.supportTicket.count({ where: { status: 'OPEN' } }),
      p.outboxEvent.count({ where: { publishedAt: null, attempts: { gte: STUCK_ATTEMPTS } } }),
    ]);

    const pct = new Map(progress.map((r) => [r.courseId, r.progress]));
    const att = Object.fromEntries(attendance.map((a) => [a.status, a._count._all])) as Partial<
      Record<'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED', number>
    >;
    const marked = attendance.reduce((n, a) => n + a._count._all, 0);
    const present = att.PRESENT ?? 0;
    const late = att.LATE ?? 0;
    return {
      ...range,
      programs,
      coursesPublished,
      cohortsRunning,
      enrollmentsByStatus: byStatus.map((b) => ({ key: b.status, count: b._count._all })),
      newEnrollments: byStatus.reduce((n, b) => n + b._count._all, 0),
      courses: courses.map((c): CourseRow => ({
        courseId: c.courseId,
        title: { ar: c.nameAr, en: c.nameEn },
        enrollments: c.enrollments,
        active: c.active,
        completed: c.completed,
        progress: pct.get(c.courseId) ?? 0,
      })),
      attendance: {
        marked,
        present,
        late,
        absent: att.ABSENT ?? 0,
        excused: att.EXCUSED ?? 0,
        // late still counts as attended
        rate: marked ? Math.round(((present + late) / marked) * 100) : 0,
      },
      certificatesIssued,
      lessonsCompleted,
      pending: {
        projectsToReview,
        submissionsToReview,
        newMessages,
        newPartnerships,
        openTickets,
        stuckEvents,
      },
    };
  }
}

@ApiTags('admin reports')
@ApiBearerAuth()
@RequirePermissions('reports.read')
@Controller('admin/reports')
export class LmsReportController {
  constructor(private readonly reports: LmsReportService) {}

  @Get('lms')
  lms(@Query('from') from?: string, @Query('to') to?: string) {
    return this.reports.report({ from, to });
  }
}
