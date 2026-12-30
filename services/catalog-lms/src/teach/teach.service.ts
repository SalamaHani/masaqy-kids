import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ATTENDANCE_OPENS_MINUTES_BEFORE,
  ATTENDANCE_STATUSES,
  attendanceRate,
  average,
  percent,
  type AccessTokenClaims,
  type AttendanceSheet,
  type GroupReport,
  type GroupReportStudent,
  type TeachCohort,
  type TeachSession,
} from '@masaqy/contracts';
import { outboxEvent } from '@masaqy/nest-common';
import { z } from 'zod';
import type { Cohort, CohortSession, Course, Program } from '../../generated/prisma';
import { issues } from '../catalog/catalog.schemas';
import { AuditService, PrismaService, type RequestContext } from '../common';
import { L } from '../lessons/lesson-view';

/** Children who count in a group: still learning or finished, never cancelled. */
const IN_GROUP = { status: { in: ['ACTIVE' as const, 'COMPLETED' as const] } };
const MAX_RANGE_DAYS = 62;

const marksSchema = z
  .object({
    marks: z
      .array(
        z
          .object({
            enrollmentId: z.string().uuid(),
            status: z.enum(ATTENDANCE_STATUSES),
            note: z.string().trim().max(300).default(''),
          })
          .strict(),
      )
      .min(1)
      .max(200),
  })
  .strict()
  .refine(
    (v) => new Set(v.marks.map((m) => m.enrollmentId)).size === v.marks.length,
    'a child is listed twice',
  );

const rangeSchema = z
  .object({
    from: z.string().datetime({ offset: true }),
    to: z.string().datetime({ offset: true }),
  })
  .refine((r) => new Date(r.to) > new Date(r.from), 'to must be after from')
  .refine(
    (r) => new Date(r.to).getTime() - new Date(r.from).getTime() <= MAX_RANGE_DAYS * 86_400_000,
    `at most ${MAX_RANGE_DAYS} days`,
  );

type CohortFull = Cohort & { course: Course & { program: Program } };

/**
 * The trainer's side (ADR 0014). "Mine" = cohorts whose trainerId is the caller. An admin
 * (catalog.manage) may open any group's attendance and report too, so the admin pages can link
 * here. Children appear by display name only: no parent ids, contacts or payments.
 */
@Injectable()
export class TeachService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private async cohortFor(me: AccessTokenClaims, cohortId: string): Promise<CohortFull> {
    const c = await this.prisma.cohort.findUnique({
      where: { id: cohortId },
      include: { course: { include: { program: true } } },
    });
    if (!c) throw new NotFoundException('Cohort not found.');
    if (c.trainerId === me.sub || me.perms.includes('catalog.manage')) return c;
    throw new ForbiddenException('This is not one of your groups.');
  }

  private sessionView(
    s: CohortSession,
    c: { id: string; course: Course },
    marked: number,
    students: number,
  ): TeachSession {
    return {
      id: s.id,
      cohortId: c.id,
      index: s.index,
      startsAt: s.startsAt.toISOString(),
      minutes: s.minutes,
      courseName: L(c.course.nameAr, c.course.nameEn),
      marked,
      students,
    };
  }

  /** Marks per session, for a set of sessions. */
  private async markedBySession(sessionIds: string[]) {
    if (!sessionIds.length) return new Map<string, number>();
    const rows = await this.prisma.attendance.groupBy({
      by: ['sessionId'],
      where: { sessionId: { in: sessionIds }, enrollment: IN_GROUP },
      _count: { _all: true },
    });
    return new Map(rows.map((r) => [r.sessionId, r._count._all]));
  }

  private async cohortViews(cohorts: CohortFull[], now = new Date()): Promise<TeachCohort[]> {
    if (!cohorts.length) return [];
    const ids = cohorts.map((c) => c.id);
    const [students, sessions, toReview] = await Promise.all([
      this.prisma.enrollment.groupBy({
        by: ['cohortId'],
        where: { cohortId: { in: ids }, ...IN_GROUP },
        _count: { _all: true },
      }),
      this.prisma.cohortSession.findMany({
        where: { cohortId: { in: ids } },
        orderBy: { startsAt: 'asc' },
      }),
      this.prisma.submission.groupBy({
        by: ['assignmentId'],
        where: { status: 'SUBMITTED', assignment: { cohortId: { in: ids } } },
        _count: { _all: true },
      }),
    ]);
    const assignmentCohort = new Map(
      (
        await this.prisma.assignment.findMany({
          where: { id: { in: toReview.map((r) => r.assignmentId) } },
          select: { id: true, cohortId: true },
        })
      ).map((a) => [a.id, a.cohortId]),
    );
    const reviewBy = new Map<string, number>();
    for (const r of toReview) {
      const cid = assignmentCohort.get(r.assignmentId)!;
      reviewBy.set(cid, (reviewBy.get(cid) ?? 0) + r._count._all);
    }
    const studentsBy = new Map(students.map((s) => [s.cohortId, s._count._all]));
    // the next session is the first that has not ended yet
    const next = new Map<string, CohortSession>();
    const done = new Map<string, number>();
    for (const s of sessions) {
      const ended = s.startsAt.getTime() + s.minutes * 60_000 <= now.getTime();
      if (ended) done.set(s.cohortId, (done.get(s.cohortId) ?? 0) + 1);
      else if (!next.has(s.cohortId)) next.set(s.cohortId, s);
    }
    const marked = await this.markedBySession([...next.values()].map((s) => s.id));

    return cohorts.map((c) => {
      const n = studentsBy.get(c.id) ?? 0;
      const ns = next.get(c.id);
      return {
        id: c.id,
        courseName: L(c.course.nameAr, c.course.nameEn),
        programName: L(c.course.program.nameAr, c.course.program.nameEn),
        status: c.status,
        location: L(c.locationAr, c.locationEn),
        startsAt: c.startsAt?.toISOString() ?? null,
        endsAt: c.endsAt?.toISOString() ?? null,
        students: n,
        sessionsCount: sessions.filter((s) => s.cohortId === c.id).length,
        sessionsDone: done.get(c.id) ?? 0,
        nextSession: ns ? this.sessionView(ns, c, marked.get(ns.id) ?? 0, n) : null,
        toReview: reviewBy.get(c.id) ?? 0,
      };
    });
  }

  // ---------- my groups and my week ----------

  async myCohorts(me: AccessTokenClaims): Promise<TeachCohort[]> {
    const cohorts = await this.prisma.cohort.findMany({
      where: { trainerId: me.sub },
      include: { course: { include: { program: true } } },
      orderBy: [{ startsAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
      take: 100,
    });
    const views = await this.cohortViews(cohorts);
    // running and upcoming groups first, finished and cancelled ones last
    const rank = (c: TeachCohort) => (c.status === 'CANCELLED' ? 2 : c.nextSession ? 0 : 1);
    return views.sort((a, b) => rank(a) - rank(b));
  }

  async schedule(me: AccessTokenClaims, query: unknown): Promise<TeachSession[]> {
    const r = rangeSchema.safeParse(query);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    const sessions = await this.prisma.cohortSession.findMany({
      where: {
        startsAt: { gte: new Date(r.data.from), lt: new Date(r.data.to) },
        cohort: { trainerId: me.sub, status: 'ACTIVE' },
      },
      include: { cohort: { include: { course: true } } },
      orderBy: { startsAt: 'asc' },
      take: 500,
    });
    const cohortIds = [...new Set(sessions.map((s) => s.cohortId))];
    const [students, marked] = await Promise.all([
      this.prisma.enrollment.groupBy({
        by: ['cohortId'],
        where: { cohortId: { in: cohortIds }, ...IN_GROUP },
        _count: { _all: true },
      }),
      this.markedBySession(sessions.map((s) => s.id)),
    ]);
    const n = new Map(students.map((s) => [s.cohortId, s._count._all]));
    return sessions.map((s) =>
      this.sessionView(s, s.cohort, marked.get(s.id) ?? 0, n.get(s.cohortId) ?? 0),
    );
  }

  // ---------- attendance ----------

  private async sessionFor(me: AccessTokenClaims, sessionId: string) {
    const s = await this.prisma.cohortSession.findUnique({ where: { id: sessionId } });
    if (!s) throw new NotFoundException('Session not found.');
    const cohort = await this.cohortFor(me, s.cohortId);
    return { s, cohort };
  }

  private canMark(s: CohortSession, now = new Date()) {
    return s.startsAt.getTime() - ATTENDANCE_OPENS_MINUTES_BEFORE * 60_000 <= now.getTime();
  }

  async sheet(me: AccessTokenClaims, sessionId: string): Promise<AttendanceSheet> {
    const { s, cohort } = await this.sessionFor(me, sessionId);
    const enrollments = await this.prisma.enrollment.findMany({
      where: { cohortId: cohort.id, ...IN_GROUP },
      select: {
        id: true,
        childName: true,
        attendance: { where: { sessionId }, select: { status: true, note: true } },
      },
      orderBy: { childName: 'asc' },
    });
    const marked = enrollments.filter((e) => e.attendance.length).length;
    return {
      session: this.sessionView(s, cohort, marked, enrollments.length),
      canMark: this.canMark(s),
      rows: enrollments.map((e) => ({
        enrollmentId: e.id,
        childName: e.childName,
        status: e.attendance[0]?.status ?? null,
        note: e.attendance[0]?.note ?? '',
      })),
    };
  }

  async mark(
    me: AccessTokenClaims,
    sessionId: string,
    body: unknown,
    ctx: RequestContext,
  ): Promise<AttendanceSheet> {
    const { s, cohort } = await this.sessionFor(me, sessionId);
    const r = marksSchema.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    if (cohort.status !== 'ACTIVE')
      throw new ConflictException('This group is cancelled; attendance is closed.');
    if (!this.canMark(s))
      throw new ConflictException(
        `Attendance opens ${ATTENDANCE_OPENS_MINUTES_BEFORE} minutes before the session starts.`,
      );
    const ids = r.data.marks.map((m) => m.enrollmentId);
    const children = await this.prisma.enrollment.findMany({
      where: { id: { in: ids }, cohortId: cohort.id, ...IN_GROUP },
      select: {
        id: true,
        parentId: true,
        childId: true,
        childName: true,
        attendance: { where: { sessionId }, select: { status: true } },
      },
    });
    if (children.length !== ids.length)
      throw new BadRequestException('A child is not in this group.');
    const byId = new Map(children.map((c) => [c.id, c]));

    await this.prisma.$transaction(async (tx) => {
      for (const m of r.data.marks) {
        const row = await tx.attendance.upsert({
          where: { sessionId_enrollmentId: { sessionId, enrollmentId: m.enrollmentId } },
          create: {
            sessionId,
            enrollmentId: m.enrollmentId,
            status: m.status,
            note: m.note,
            markedBy: me.sub,
          },
          update: { status: m.status, note: m.note, markedBy: me.sub },
        });
        // tell the parent once, when a child becomes absent (not on every re-save)
        const child = byId.get(m.enrollmentId)!;
        if (m.status === 'ABSENT' && child.attendance[0]?.status !== 'ABSENT')
          await tx.outboxEvent.create({
            data: outboxEvent('lms.attendance.absent', {
              attendanceId: row.id,
              childId: child.childId,
              parentId: child.parentId,
              childName: child.childName,
              courseName: { ar: cohort.course.nameAr, en: cohort.course.nameEn },
              sessionStartsAt: s.startsAt.toISOString(),
            }),
          });
      }
    });
    await this.audit.record(
      {
        action: 'teach.attendance_marked',
        actorId: me.sub,
        targetType: 'cohort_session',
        targetId: sessionId,
        metadata: { cohortId: cohort.id, count: ids.length },
      },
      ctx,
    );
    return this.sheet(me, sessionId);
  }

  // ---------- the group report ----------

  async report(me: AccessTokenClaims, cohortId: string): Promise<GroupReport> {
    const cohort = await this.cohortFor(me, cohortId);
    const now = new Date();
    const [[view], sessions, enrollments, lessons, assignments] = await Promise.all([
      this.cohortViews([cohort], now),
      this.prisma.cohortSession.findMany({ where: { cohortId }, orderBy: { index: 'asc' } }),
      this.prisma.enrollment.findMany({
        where: { cohortId, ...IN_GROUP },
        select: {
          id: true,
          childName: true,
          progress: { where: { status: 'COMPLETED' }, select: { lessonId: true } },
          attendance: { select: { status: true } },
          attempts: { select: { quizId: true, percent: true, passed: true } },
          certificate: { select: { id: true, code: true, revokedAt: true } },
          submissions: {
            where: { assignment: { published: true } },
            select: { status: true, score: true, assignment: { select: { maxScore: true } } },
          },
        },
        orderBy: { childName: 'asc' },
      }),
      this.prisma.lesson.findMany({
        where: { published: true, module: { courseId: cohort.courseId } },
        orderBy: [{ module: { position: 'asc' } }, { position: 'asc' }],
        select: {
          id: true,
          titleAr: true,
          titleEn: true,
          type: true,
          quiz: { select: { id: true } },
        },
      }),
      this.prisma.assignment.count({ where: { cohortId, published: true } }),
    ]);
    const marked = await this.markedBySession(sessions.map((s) => s.id));
    const lessonIds = new Set(lessons.map((l) => l.id));
    const quizIds = new Set(lessons.flatMap((l) => (l.quiz ? [l.quiz.id] : [])));
    const completedBy = new Map<string, number>();

    const students: GroupReportStudent[] = enrollments.map((e) => {
      const done = e.progress.filter((p) => lessonIds.has(p.lessonId));
      for (const p of done) completedBy.set(p.lessonId, (completedBy.get(p.lessonId) ?? 0) + 1);
      const counts = { present: 0, late: 0, absent: 0, excused: 0 };
      for (const a of e.attendance) counts[a.status.toLowerCase() as keyof typeof counts]++;
      // best try per quiz (only quizzes still in the course)
      const best = new Map<string, { percent: number; passed: boolean }>();
      for (const a of e.attempts) {
        if (!quizIds.has(a.quizId)) continue;
        const b = best.get(a.quizId);
        if (!b || a.percent > b.percent)
          best.set(a.quizId, { percent: a.percent, passed: a.passed || !!b?.passed });
        else if (a.passed) b.passed = true;
      }
      const reviewed = e.submissions.filter((s) => s.status === 'REVIEWED' && s.score !== null);
      return {
        enrollmentId: e.id,
        childName: e.childName,
        completedLessons: done.length,
        progressPercent: percent(done.length, lessons.length),
        attendance: { ...counts, rate: attendanceRate(counts) },
        quizAverage: average([...best.values()].map((b) => b.percent)),
        quizzesPassed: [...best.values()].filter((b) => b.passed).length,
        assignmentsSubmitted: e.submissions.length,
        eligible: lessons.length > 0 && done.length === lessons.length,
        certificate: e.certificate
          ? {
              id: e.certificate.id,
              code: e.certificate.code,
              revoked: e.certificate.revokedAt !== null,
            }
          : null,
        assignmentAverage: average(
          reviewed.map((s) => Math.round((s.score! / s.assignment.maxScore) * 100)),
        ),
      };
    });

    return {
      cohort: view!,
      sessions: sessions.map((s) => ({
        ...this.sessionView(s, cohort, marked.get(s.id) ?? 0, enrollments.length),
        past: s.startsAt.getTime() + s.minutes * 60_000 <= now.getTime(),
      })),
      lessons: lessons.map((l) => ({
        id: l.id,
        title: L(l.titleAr, l.titleEn),
        type: l.type,
        completed: completedBy.get(l.id) ?? 0,
      })),
      quizzes: quizIds.size,
      assignments,
      students,
      averages: {
        progress: average(students.map((s) => s.progressPercent)),
        attendance: average(students.map((s) => s.attendance.rate)),
        quiz: average(students.map((s) => s.quizAverage)),
        assignment: average(students.map((s) => s.assignmentAverage)),
      },
    };
  }
}
