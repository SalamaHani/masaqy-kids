import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { percent } from '@masaqy/contracts';
import { outboxEvent } from '@masaqy/nest-common';
import type { Enrollment } from '../../generated/prisma';
import { issues } from '../catalog/catalog.schemas';
import { AuditService, PrismaService, type RequestContext } from '../common';
import { enrollSchema } from './lessons.schemas';

/**
 * Enrollments (ADR 0011). Staff add children by hand now (cash, scholarship, school groups);
 * Step 16 adds online checkout with the same seat rules. A seat is taken and released with
 * one guarded UPDATE, so two parallel enrollments can never overbook a group.
 */
@Injectable()
export class EnrollmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private view(e: Enrollment, totalLessons: number, completed: number) {
    return {
      id: e.id,
      childId: e.childId,
      parentId: e.parentId,
      childName: e.childName,
      status: e.status,
      source: e.source,
      createdAt: e.createdAt.toISOString(),
      progressPercent: percent(completed, totalLessons),
    };
  }

  private async publishedLessonCount(courseId: string) {
    return this.prisma.lesson.count({ where: { published: true, module: { courseId } } });
  }

  async list(cohortId: string) {
    const cohort = await this.prisma.cohort.findUnique({ where: { id: cohortId } });
    if (!cohort) throw new NotFoundException('Cohort not found.');
    const [rows, total] = await Promise.all([
      this.prisma.enrollment.findMany({
        where: { cohortId },
        orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
        include: {
          _count: {
            select: { progress: { where: { status: 'COMPLETED', lesson: { published: true } } } },
          },
        },
      }),
      this.publishedLessonCount(cohort.courseId),
    ]);
    return rows.map((e) => this.view(e, total, e._count.progress));
  }

  async enroll(cohortId: string, body: unknown, actorId: string, ctx: RequestContext) {
    const r = enrollSchema.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    const input = r.data;

    const id = await this.prisma.$transaction(async (tx) => {
      const cohort = await tx.cohort.findUnique({
        where: { id: cohortId },
        include: { course: { select: { nameAr: true, nameEn: true } } },
      });
      if (!cohort) throw new NotFoundException('Cohort not found.');
      if (cohort.status !== 'ACTIVE') throw new ConflictException('This group is cancelled.');

      const existing = await tx.enrollment.findUnique({
        where: { childId_cohortId: { childId: input.childId, cohortId } },
      });
      if (existing && existing.status !== 'CANCELLED') {
        throw new ConflictException('This child is already in this group.');
      }
      // one guarded UPDATE takes the seat; 0 rows means the group is full
      const seat = await tx.cohort.updateMany({
        where: { id: cohortId, seatsTaken: { lt: cohort.capacity } },
        data: { seatsTaken: { increment: 1 } },
      });
      if (!seat.count) throw new ConflictException('This group is full.');

      const e = existing
        ? await tx.enrollment.update({
            where: { id: existing.id },
            data: {
              status: 'ACTIVE',
              source: 'MANUAL',
              createdBy: actorId,
              childName: input.childName,
            },
          })
        : await tx.enrollment.create({
            data: { ...input, cohortId, status: 'ACTIVE', source: 'MANUAL', createdBy: actorId },
          });
      await tx.outboxEvent.create({
        data: outboxEvent('lms.enrollment.activated', {
          enrollmentId: e.id,
          childId: e.childId,
          parentId: e.parentId,
          childName: e.childName,
          courseName: { ar: cohort.course.nameAr, en: cohort.course.nameEn },
          startsAt: cohort.startsAt?.toISOString() ?? null,
        }),
      });
      return e.id;
    });
    await this.audit.record(
      {
        action: 'lms.enrollment_created',
        actorId,
        targetType: 'enrollment',
        targetId: id,
        metadata: { cohortId },
      },
      ctx,
    );
    const e = await this.prisma.enrollment.findUniqueOrThrow({ where: { id } });
    const cohort = await this.prisma.cohort.findUniqueOrThrow({ where: { id: cohortId } });
    return this.view(e, await this.publishedLessonCount(cohort.courseId), 0);
  }

  /** Cancels and gives the seat back. Progress is kept in case the child comes back. */
  async cancel(id: string, actorId: string, ctx: RequestContext) {
    // paid places (and seats held during a payment) are released through billing: a refund
    const paid = await this.prisma.enrollment.findUnique({
      where: { id },
      select: { source: true, status: true },
    });
    if (paid?.source === 'PAYMENT' && paid.status !== 'CANCELLED')
      throw new ConflictException({
        message: 'This place was paid online. Refund the order to cancel it.',
        code: 'PAID_ENROLLMENT',
      });
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.enrollment.updateMany({
        where: { id, status: { not: 'CANCELLED' } },
        data: { status: 'CANCELLED' },
      });
      if (!res.count) {
        if (await tx.enrollment.findUnique({ where: { id }, select: { id: true } })) {
          throw new ConflictException('This enrollment is already cancelled.');
        }
        throw new NotFoundException('Enrollment not found.');
      }
      const e = await tx.enrollment.findUniqueOrThrow({ where: { id } });
      await tx.cohort.updateMany({
        where: { id: e.cohortId, seatsTaken: { gt: 0 } },
        data: { seatsTaken: { decrement: 1 } },
      });
    });
    await this.audit.record(
      { action: 'lms.enrollment_cancelled', actorId, targetType: 'enrollment', targetId: id },
      ctx,
    );
  }
}
