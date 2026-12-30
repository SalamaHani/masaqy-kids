import type { Localized } from './cms';
import type { Interest } from './children';

/**
 * Catalog shapes (requirements §4.3–4.6).
 * Program = an educational path or field ("AI School"). Course = a specific training experience
 * inside a program that families enroll in. Cohort (Step 10) = a scheduled group of a course.
 */

/** A program's field reuses the academy's learning fields (same list as children's interests). */
export type ProgramField = Interest;

export const LEVELS = ['BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'ALL_LEVELS'] as const;
export type Level = (typeof LEVELS)[number];

export const DELIVERY_MODES = ['IN_PERSON', 'ONLINE', 'HYBRID'] as const;
export type DeliveryMode = (typeof DELIVERY_MODES)[number];

export const PROGRAM_SORTS = ['featured', 'name', 'newest'] as const;
export type ProgramSort = (typeof PROGRAM_SORTS)[number];

/** Ages are stored as a range, so any age-band scheme (4–6… or 6–8…) can filter by overlap. */
export interface AgeRange {
  ageMin: number;
  ageMax: number;
}

/** One stage of a program's learning path (e.g. "Explorer, ages 6–8"). */
export interface PathwayStep {
  title: Localized;
  body: Localized;
  ageMin?: number;
  ageMax?: number;
}

export interface ProgramCard extends AgeRange {
  id: string;
  slug: string;
  field: ProgramField;
  level: Level;
  name: Localized;
  summary: Localized;
  imageId: string | null;
  featured: boolean;
  /** published within the last 30 days */
  isNew: boolean;
}

export interface Program extends ProgramCard {
  description: Localized;
  pathway: PathwayStep[];
  projects: Localized[];
  modules: Localized[];
  tools: string[];
  method: Localized;
  requirements: Localized;
  totalHours: number | null;
  published: boolean;
  courses?: CourseCard[];
}

export interface CourseCard extends AgeRange {
  id: string;
  slug: string;
  program: { id: string; slug: string; name: Localized; field: ProgramField };
  level: Level;
  name: Localized;
  summary: Localized;
  sessionsCount: number;
  sessionMinutes: number;
  durationWeeks: number;
  deliveryMode: DeliveryMode;
  /** price in halalas (1 SAR = 100 halalas): integers, no rounding errors */
  priceHalalas: number;
  imageId: string | null;
  featured: boolean;
  /** best availability over the course's published cohorts; null = no dates yet */
  availability: Availability | null;
  /** the soonest cohort that has not started yet */
  nextStartsAt: string | null;
}

export interface Course extends CourseCard {
  description: Localized;
  objectives: Localized[];
  skills: Localized[];
  prerequisites: Localized;
  cancellationPolicy: Localized;
  published: boolean;
  cohorts?: PublicCohort[];
}

export const MIN_CATALOG_AGE = 3;
export const MAX_CATALOG_AGE = 18;

/** Slugs are the public address of a program or course: lowercase latin, digits, hyphens. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "4-6" → { ageMin: 4, ageMax: 6 } (an age-group filter value). */
export function parseAgeBand(band: string): AgeRange | null {
  const m = /^(\d{1,2})-(\d{1,2})$/.exec(band);
  if (!m) return null;
  const ageMin = Number(m[1]);
  const ageMax = Number(m[2]);
  return ageMin <= ageMax ? { ageMin, ageMax } : null;
}

export function formatSar(halalas: number, locale: 'ar' | 'en'): string {
  return new Intl.NumberFormat(locale === 'ar' ? 'ar-SA-u-nu-latn' : 'en-SA', {
    style: 'currency',
    currency: 'SAR',
    minimumFractionDigits: halalas % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(halalas / 100);
}

// ---------- cohorts (Step 10) ----------

/**
 * The academy works in Saudi time. Riyadh has no daylight saving, so a fixed +03:00 offset is exact.
 */
export const ACADEMY_TIME_ZONE = 'Asia/Riyadh';
export const ACADEMY_UTC_OFFSET = '+03:00';

/** 0 = Sunday … 6 = Saturday (same as Date.getUTCDay). The Saudi week starts on Sunday. */
export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export const COHORT_STATUSES = ['ACTIVE', 'CANCELLED'] as const;
export type CohortStatus = (typeof COHORT_STATUSES)[number];

/**
 * What a family can do with a cohort right now:
 * open = can register, upcoming = registration opens later, full = no seats left,
 * closed = registration closed (closed by admin, past the close date, or already started).
 */
export const AVAILABILITIES = ['open', 'upcoming', 'full', 'closed'] as const;
export type Availability = (typeof AVAILABILITIES)[number];

export interface CohortSession {
  id: string;
  index: number;
  /** ISO timestamp */
  startsAt: string;
  minutes: number;
}

/** A recurring weekly pattern that generates a cohort's sessions. */
export interface SchedulePattern {
  /** YYYY-MM-DD, Saudi date of the first possible session */
  startsOn: string;
  weekdays: number[];
  /** HH:mm, Saudi time */
  startTime: string;
  count: number;
  minutes: number;
}

export interface PublicCohort {
  id: string;
  startsAt: string | null;
  endsAt: string | null;
  weekdays: number[];
  startTime: string;
  sessionsCount: number;
  trainerName: string | null;
  location: Localized;
  capacity: number;
  seatsLeft: number;
  availability: Availability;
  enrollmentOpensAt: string | null;
  enrollmentClosesAt: string | null;
}

export interface AdminCohort extends PublicCohort {
  course: { id: string; slug: string; name: Localized };
  trainerId: string | null;
  seatsTaken: number;
  enrollmentClosed: boolean;
  status: CohortStatus;
  published: boolean;
  sessions?: CohortSession[];
}

/** Best first: a course is "open" if any of its cohorts is open, and so on. */
export const AVAILABILITY_RANK: Record<Availability, number> = {
  open: 0,
  upcoming: 1,
  full: 2,
  closed: 3,
};

export interface AvailabilityInput {
  status: CohortStatus;
  enrollmentClosed: boolean;
  enrollmentOpensAt: Date | null;
  enrollmentClosesAt: Date | null;
  startsAt: Date | null;
  capacity: number;
  seatsTaken: number;
}

/** One rule for availability, used by the API and its tests. */
export function availabilityOf(c: AvailabilityInput, now = new Date()): Availability {
  if (c.status === 'CANCELLED' || c.enrollmentClosed || !c.startsAt) return 'closed';
  if (c.enrollmentClosesAt && now >= c.enrollmentClosesAt) return 'closed';
  // no joining after the first session has started
  if (now >= c.startsAt) return 'closed';
  if (c.enrollmentOpensAt && now < c.enrollmentOpensAt) return 'upcoming';
  if (c.seatsTaken >= c.capacity) return 'full';
  return 'open';
}

/**
 * Session start times for a weekly pattern, in Saudi time, from `startsOn` onwards.
 * Returns ISO strings; stops after `count` sessions (or after ~3 years as a safety net).
 */
export function generateSessionTimes(
  p: Pick<SchedulePattern, 'startsOn' | 'weekdays' | 'startTime' | 'count'>,
): string[] {
  const days = new Set(p.weekdays);
  const out: string[] = [];
  if (!days.size) return out;
  const day = new Date(`${p.startsOn}T00:00:00Z`);
  for (let i = 0; i < 1100 && out.length < p.count; i++) {
    if (days.has(day.getUTCDay())) {
      const date = day.toISOString().slice(0, 10);
      out.push(new Date(`${date}T${p.startTime}:00${ACADEMY_UTC_OFFSET}`).toISOString());
    }
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}

/** What the course service returns when it holds a seat for an online checkout (Step 16). */
export interface SeatHold {
  enrollmentId: string;
  holdExpiresAt: string;
  priceHalalas: number;
  courseName: Localized;
  programName: Localized;
  courseSlug: string;
  startsAt: string | null;
}
