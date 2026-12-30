import {
  AVAILABILITY_RANK,
  availabilityOf,
  type Availability,
  type Localized,
} from '@masaqy/contracts';
import type { Cohort, CohortSession, Course, Prisma } from '../../generated/prisma';

const L = (ar: string, en: string): Localized => ({ ar, en });
const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** Cohorts the public may see: published, not cancelled, scheduled, and not finished yet. */
export const publicCohortWhere = (now = new Date()): Prisma.CohortWhereInput => ({
  published: true,
  status: 'ACTIVE',
  startsAt: { not: null },
  endsAt: { gte: now },
});

export function publicCohort(c: Cohort, sessionsCount: number, now = new Date()) {
  return {
    id: c.id,
    startsAt: iso(c.startsAt),
    endsAt: iso(c.endsAt),
    weekdays: c.weekdays,
    startTime: c.startTime,
    sessionsCount,
    trainerName: c.trainerName || null,
    location: L(c.locationAr, c.locationEn),
    capacity: c.capacity,
    seatsLeft: Math.max(0, c.capacity - c.seatsTaken),
    availability: availabilityOf(c, now),
    enrollmentOpensAt: iso(c.enrollmentOpensAt),
    enrollmentClosesAt: iso(c.enrollmentClosesAt),
  };
}

export function adminCohort(
  c: Cohort & { course: Course; sessions?: CohortSession[]; _count?: { sessions: number } },
  now = new Date(),
) {
  const sessionsCount = c.sessions?.length ?? c._count?.sessions ?? 0;
  return {
    ...publicCohort(c, sessionsCount, now),
    course: { id: c.course.id, slug: c.course.slug, name: L(c.course.nameAr, c.course.nameEn) },
    trainerId: c.trainerId,
    seatsTaken: c.seatsTaken,
    enrollmentClosed: c.enrollmentClosed,
    status: c.status,
    published: c.published,
    ...(c.sessions
      ? {
          sessions: c.sessions.map((s) => ({
            id: s.id,
            index: s.index,
            startsAt: s.startsAt.toISOString(),
            minutes: s.minutes,
          })),
        }
      : {}),
  };
}

/** A course card's summary of its public cohorts: the best availability and the next start. */
export function courseAvailability(
  cohorts: Cohort[] | undefined,
  now = new Date(),
): { availability: Availability | null; nextStartsAt: string | null } {
  if (!cohorts?.length) return { availability: null, nextStartsAt: null };
  let best: Availability | null = null;
  let next: Date | null = null;
  for (const c of cohorts) {
    const a = availabilityOf(c, now);
    if (!best || AVAILABILITY_RANK[a] < AVAILABILITY_RANK[best]) best = a;
    if (c.startsAt && c.startsAt > now && (!next || c.startsAt < next)) next = c.startsAt;
  }
  return { availability: best, nextStartsAt: iso(next) };
}
