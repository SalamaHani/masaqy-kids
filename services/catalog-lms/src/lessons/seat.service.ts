import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { availabilityOf, type SeatHold } from '@masaqy/contracts';
import { z } from 'zod';
import { issues } from '../catalog/catalog.schemas';
import { AuditService, PrismaService } from '../common';
import { L } from './lesson-view';

const reserveSchema = z
  .object({
    orderId: z.string().uuid(),
    cohortId: z.string().uuid(),
    childId: z.string().uuid(),
    parentId: z.string().uuid(),
    childName: z.string().trim().min(1).max(80),
    childAge: z.number().int().min(1).max(30),
    holdMinutes: z.number().int().min(5).max(120),
  })
  .strict();
const orderRef = z.object({ orderId: z.string().uuid() }).strict();

/** 409 with a machine-readable code the billing service maps to a message. */
const conflict = (code: string, message: string) => new ConflictException({ message, code });

/**
 * Seats for online checkout (ADR 0016), called only by the billing service.
 * reserve: hold a seat (PENDING) while the parent pays. confirm: payment arrived, the child is in.
 * release: payment failed, expired, cancelled or refunded; the seat goes back.
 * Every seat change is one guarded UPDATE, the same rule as manual enrollments.
 */
@Injectable()
export class SeatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async reserve(body: unknown): Promise<SeatHold> {
    const r = reserveSchema.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    const input = r.data;
    const now = new Date();

    const hold = await this.prisma.$transaction(async (tx) => {
      const cohort = await tx.cohort.findUnique({
        where: { id: input.cohortId },
        include: { course: { include: { program: true } } },
      });
      if (!cohort || !cohort.published || !cohort.course.published)
        throw new NotFoundException('Group not found.');
      const availability = availabilityOf(cohort, now);
      if (availability === 'full') throw conflict('FULL', 'This group is full.');
      if (availability !== 'open') throw conflict('CLOSED', 'Registration is not open.');
      if (input.childAge < cohort.course.ageMin || input.childAge > cohort.course.ageMax)
        throw conflict('AGE', 'This course is for another age group.');

      const existing = await tx.enrollment.findUnique({
        where: { childId_cohortId: { childId: input.childId, cohortId: input.cohortId } },
      });
      if (existing && existing.status !== 'CANCELLED')
        throw conflict(
          existing.status === 'PENDING' ? 'PAYMENT_IN_PROGRESS' : 'ALREADY_ENROLLED',
          'This child already has a place in this group.',
        );
      const seat = await tx.cohort.updateMany({
        where: { id: cohort.id, seatsTaken: { lt: cohort.capacity } },
        data: { seatsTaken: { increment: 1 } },
      });
      if (!seat.count) throw conflict('FULL', 'This group is full.');

      const holdExpiresAt = new Date(now.getTime() + input.holdMinutes * 60_000);
      const data = {
        status: 'PENDING' as const,
        source: 'PAYMENT' as const,
        childName: input.childName,
        parentId: input.parentId,
        holdExpiresAt,
        orderId: input.orderId,
        createdBy: null,
      };
      const e = existing
        ? await tx.enrollment.update({ where: { id: existing.id }, data })
        : await tx.enrollment.create({
            data: { ...data, childId: input.childId, cohortId: cohort.id },
          });
      return {
        enrollmentId: e.id,
        holdExpiresAt: holdExpiresAt.toISOString(),
        priceHalalas: cohort.course.priceHalalas,
        courseName: L(cohort.course.nameAr, cohort.course.nameEn),
        programName: L(cohort.course.program.nameAr, cohort.course.program.nameEn),
        courseSlug: cohort.course.slug,
        startsAt: cohort.startsAt?.toISOString() ?? null,
      };
    });
    await this.audit.record({
      action: 'lms.seat_held',
      actorId: input.parentId,
      targetType: 'enrollment',
      targetId: hold.enrollmentId,
      metadata: { orderId: input.orderId, cohortId: input.cohortId },
    });
    return hold;
  }

  /**
   * The payment arrived. A held seat becomes a place. If the hold had already been released
   * (the payment came late), the seat is taken again if one is free; otherwise 409 SEAT_GONE and
   * billing refunds the payment. Calling it twice is harmless.
   */
  async confirm(enrollmentId: string, body: unknown) {
    const r = orderRef.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    const { orderId } = r.data;

    await this.prisma.$transaction(async (tx) => {
      const e = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
      if (!e || e.orderId !== orderId) throw new NotFoundException('Enrollment not found.');
      if (e.status === 'ACTIVE' || e.status === 'COMPLETED') return;
      if (e.status === 'CANCELLED') {
        const cohort = await tx.cohort.findUniqueOrThrow({ where: { id: e.cohortId } });
        const seat =
          cohort.status === 'ACTIVE'
            ? await tx.cohort.updateMany({
                where: { id: cohort.id, seatsTaken: { lt: cohort.capacity } },
                data: { seatsTaken: { increment: 1 } },
              })
            : { count: 0 };
        if (!seat.count) throw conflict('SEAT_GONE', 'The seat is no longer available.');
      }
      await tx.enrollment.update({
        where: { id: enrollmentId },
        data: { status: 'ACTIVE', holdExpiresAt: null },
      });
    });
    await this.audit.record({
      action: 'lms.seat_confirmed',
      actorId: null,
      targetType: 'enrollment',
      targetId: enrollmentId,
      metadata: { orderId },
    });
    return { ok: true };
  }

  /** Gives the seat back (payment failed/expired/cancelled, or a refund). Harmless twice. */
  async release(enrollmentId: string, body: unknown) {
    const r = orderRef.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    const released = await this.prisma.$transaction(async (tx) => {
      const res = await tx.enrollment.updateMany({
        where: { id: enrollmentId, orderId: r.data.orderId, status: { not: 'CANCELLED' } },
        data: { status: 'CANCELLED', holdExpiresAt: null },
      });
      if (!res.count) {
        const e = await tx.enrollment.findUnique({ where: { id: enrollmentId } });
        if (!e || e.orderId !== r.data.orderId) throw new NotFoundException('Enrollment not found.');
        return false;
      }
      const e = await tx.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } });
      await tx.cohort.updateMany({
        where: { id: e.cohortId, seatsTaken: { gt: 0 } },
        data: { seatsTaken: { decrement: 1 } },
      });
      return true;
    });
    if (released)
      await this.audit.record({
        action: 'lms.seat_released',
        actorId: null,
        targetType: 'enrollment',
        targetId: enrollmentId,
        metadata: { orderId: r.data.orderId },
      });
    return { ok: true, released };
  }
}
