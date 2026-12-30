import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateSessionTimes } from '@masaqy/contracts';
import type { z } from 'zod';
import { Prisma } from '../../generated/prisma';
import { AuditService, PrismaService, type RequestContext } from '../common';
import { issues } from './catalog.schemas';
import { adminCohort } from './cohort-view';
import {
  cohortListQuerySchema,
  createCohortSchema,
  enrollmentSwitchSchema,
  scheduleSchema,
  sessionUpdateSchema,
  updateCohortSchema,
  type ScheduleInput,
} from './cohort.schemas';

type Tx = Prisma.TransactionClient;

const withCourse = { course: true } as const;
const withSessions = { course: true, sessions: { orderBy: { startsAt: 'asc' as const } } } as const;

function parse<S extends z.ZodTypeAny>(schema: S, body: unknown): z.infer<S> {
  const r = schema.safeParse(body);
  if (!r.success) throw new BadRequestException({ message: issues(r.error) });
  return r.data;
}

const date = (v: string | null) => (v ? new Date(v) : null);

/**
 * Cohorts (ADR 0010): a scheduled group of a course. Seats are taken by enrollments (Step 16)
 * with atomic updates; here admins plan dates, seats, the trainer and the registration window.
 */
@Injectable()
export class CohortService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Replaces all sessions from a weekly pattern and syncs the cohort's first/last dates. */
  private async writeSchedule(tx: Tx, cohortId: string, s: ScheduleInput) {
    const times = generateSessionTimes(s);
    if (times.length < s.count)
      throw new BadRequestException('Could not fit the sessions in the schedule.');
    // attendance belongs to real sessions: once taken, sessions can be moved one by one only
    if (await tx.attendance.count({ where: { session: { cohortId } } }))
      throw new ConflictException(
        'Attendance has been taken for this group; move single sessions instead of rebuilding the schedule.',
      );
    await tx.cohortSession.deleteMany({ where: { cohortId } });
    await tx.cohortSession.createMany({
      data: times.map((t, i) => ({
        cohortId,
        index: i + 1,
        startsAt: new Date(t),
        minutes: s.minutes,
      })),
    });
    await this.syncBounds(tx, cohortId, { weekdays: s.weekdays, startTime: s.startTime });
  }

  private async syncBounds(tx: Tx, cohortId: string, extra: Prisma.CohortUpdateInput = {}) {
    const agg = await tx.cohortSession.aggregate({
      where: { cohortId },
      _min: { startsAt: true },
      _max: { startsAt: true },
    });
    await tx.cohort.update({
      where: { id: cohortId },
      data: { ...extra, startsAt: agg._min.startsAt, endsAt: agg._max.startsAt },
    });
  }

  private async load(id: string) {
    const c = await this.prisma.cohort.findUnique({ where: { id }, include: withSessions });
    if (!c) throw new NotFoundException('Cohort not found.');
    return c;
  }

  async list(rawQuery: unknown) {
    const q = cohortListQuerySchema.parse(rawQuery ?? {});
    const rows = await this.prisma.cohort.findMany({
      where: q.courseId ? { courseId: q.courseId } : {},
      include: { ...withCourse, _count: { select: { sessions: true } } },
      orderBy: [{ startsAt: { sort: 'desc', nulls: 'first' } }, { createdAt: 'desc' }],
      take: 200,
    });
    return rows.map((c) => adminCohort(c));
  }

  async get(id: string) {
    return adminCohort(await this.load(id));
  }

  async create(body: unknown, actorId: string, ctx: RequestContext) {
    const input = parse(createCohortSchema, body);
    const course = await this.prisma.course.findUnique({
      where: { id: input.courseId },
      select: { id: true },
    });
    if (!course) throw new BadRequestException('The chosen course does not exist.');

    const id = await this.prisma.$transaction(async (tx) => {
      const c = await tx.cohort.create({
        data: {
          courseId: input.courseId,
          trainerId: input.trainerId,
          trainerName: input.trainerId ? input.trainerName : '',
          locationAr: input.location.ar,
          locationEn: input.location.en,
          capacity: input.capacity,
          enrollmentOpensAt: date(input.enrollmentOpensAt),
          enrollmentClosesAt: date(input.enrollmentClosesAt),
          published: input.published,
          weekdays: input.schedule.weekdays,
          startTime: input.schedule.startTime,
        },
      });
      await this.writeSchedule(tx, c.id, input.schedule);
      return c.id;
    });
    await this.audit.record(
      { action: 'catalog.cohort_created', actorId, targetType: 'cohort', targetId: id },
      ctx,
    );
    return this.get(id);
  }

  async update(id: string, body: unknown, actorId: string, ctx: RequestContext) {
    const existing = await this.load(id);
    const input = parse(updateCohortSchema, body);
    try {
      // the WHERE guard makes "capacity below seats already taken" safe against a parallel enrollment
      const res = await this.prisma.cohort.updateMany({
        where: { id, seatsTaken: { lte: input.capacity } },
        data: {
          trainerId: input.trainerId,
          trainerName: input.trainerId ? input.trainerName : '',
          locationAr: input.location.ar,
          locationEn: input.location.en,
          capacity: input.capacity,
          enrollmentOpensAt: date(input.enrollmentOpensAt),
          enrollmentClosesAt: date(input.enrollmentClosesAt),
          published: input.published,
          status: input.status,
        },
      });
      if (res.count === 0) {
        throw new ConflictException(
          `${existing.seatsTaken} seats are already taken; capacity cannot be lower.`,
        );
      }
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError)
        throw new BadRequestException('Invalid cohort settings.');
      throw err;
    }
    await this.audit.record(
      {
        action: 'catalog.cohort_updated',
        actorId,
        targetType: 'cohort',
        targetId: id,
        metadata: { capacity: input.capacity, status: input.status, trainerId: input.trainerId },
      },
      ctx,
    );
    return this.get(id);
  }

  /** The admin's open / close registration switch. Opening also drops a future "opens at". */
  async setEnrollment(id: string, body: unknown, actorId: string, ctx: RequestContext) {
    const c = await this.load(id);
    const { open } = parse(enrollmentSwitchSchema, body);
    if (open && c.status === 'CANCELLED')
      throw new ConflictException('A cancelled cohort cannot open registration.');
    await this.prisma.cohort.update({
      where: { id },
      data: open
        ? {
            enrollmentClosed: false,
            ...(c.enrollmentOpensAt && c.enrollmentOpensAt > new Date()
              ? { enrollmentOpensAt: null }
              : {}),
          }
        : { enrollmentClosed: true },
    });
    await this.audit.record(
      {
        action: open ? 'catalog.cohort_enrollment_opened' : 'catalog.cohort_enrollment_closed',
        actorId,
        targetType: 'cohort',
        targetId: id,
      },
      ctx,
    );
    return this.get(id);
  }

  /** Regenerates the whole schedule; refused (409) once attendance has been taken. */
  async reschedule(id: string, body: unknown, actorId: string, ctx: RequestContext) {
    await this.load(id);
    const s = parse(scheduleSchema, body);
    await this.prisma.$transaction((tx) => this.writeSchedule(tx, id, s));
    await this.audit.record(
      {
        action: 'catalog.cohort_rescheduled',
        actorId,
        targetType: 'cohort',
        targetId: id,
        metadata: { ...s },
      },
      ctx,
    );
    return this.get(id);
  }

  /** Moves one session (a holiday, a trainer's absence). */
  async updateSession(
    id: string,
    sessionId: string,
    body: unknown,
    actorId: string,
    ctx: RequestContext,
  ) {
    const input = parse(sessionUpdateSchema, body);
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.cohortSession.updateMany({
        where: { id: sessionId, cohortId: id },
        data: { startsAt: new Date(input.startsAt), minutes: input.minutes },
      });
      if (res.count === 0) throw new NotFoundException('Session not found.');
      await this.syncBounds(tx, id);
    });
    await this.audit.record(
      {
        action: 'catalog.cohort_session_moved',
        actorId,
        targetType: 'cohort',
        targetId: id,
        metadata: { sessionId, startsAt: input.startsAt },
      },
      ctx,
    );
    return this.get(id);
  }

  async remove(id: string, actorId: string, ctx: RequestContext) {
    // the WHERE guard keeps a cohort with enrollments; such cohorts are cancelled instead
    const res = await this.prisma.cohort.deleteMany({
      where: { id, seatsTaken: 0, enrollments: { none: {} } },
    });
    if (res.count === 0) {
      if (await this.prisma.cohort.findUnique({ where: { id }, select: { id: true } })) {
        throw new ConflictException(
          'This cohort has enrolled children. Cancel it instead of deleting it.',
        );
      }
      throw new NotFoundException('Cohort not found.');
    }
    await this.audit.record(
      { action: 'catalog.cohort_deleted', actorId, targetType: 'cohort', targetId: id },
      ctx,
    );
  }
}
