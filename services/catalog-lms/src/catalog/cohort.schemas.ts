import { AVAILABILITIES, COHORT_STATUSES } from '@masaqy/contracts';
import { z } from 'zod';

const uuid = z.string().uuid();
const text = (max: number) => z.string().trim().max(max);
const loc = (max: number) => z.object({ ar: text(max), en: text(max) }).strict();
/** ISO timestamp with an explicit offset or Z, e.g. 2027-01-10T09:00:00+03:00 */
const instant = z.string().datetime({ offset: true });
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'time must be HH:mm (24h)');

export const scheduleSchema = z
  .object({
    startsOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'startsOn must be YYYY-MM-DD'),
    weekdays: z
      .array(z.number().int().min(0).max(6))
      .min(1)
      .max(7)
      .refine((d) => new Set(d).size === d.length, 'weekdays must not repeat'),
    startTime: time,
    count: z.number().int().min(1).max(200),
    minutes: z.number().int().min(15).max(480),
  })
  .strict()
  // JS rolls 2027-02-30 over to March 2, so the date must survive a round trip unchanged
  .refine(
    (s) => {
      const d = new Date(`${s.startsOn}T00:00:00Z`);
      return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s.startsOn;
    },
    {
      message: 'startsOn is not a real date',
      path: ['startsOn'],
    },
  );

/** Settings an admin can change at any time (the schedule has its own endpoint). */
const settingsShape = {
  trainerId: uuid.nullable().default(null),
  trainerName: text(120).default(''),
  location: loc(300).default({ ar: '', en: '' }),
  capacity: z.number().int().min(1).max(200),
  enrollmentOpensAt: instant.nullable().default(null),
  enrollmentClosesAt: instant.nullable().default(null),
  published: z.boolean().default(false),
};

const settingsRules = <T extends z.ZodTypeAny>(s: T) =>
  s
    .refine(
      (v: { trainerId: string | null; trainerName: string }) =>
        !v.trainerId || v.trainerName.length > 0,
      {
        message: 'trainerName is required when a trainer is chosen',
        path: ['trainerName'],
      },
    )
    .refine(
      (v: { enrollmentOpensAt: string | null; enrollmentClosesAt: string | null }) =>
        !v.enrollmentOpensAt ||
        !v.enrollmentClosesAt ||
        new Date(v.enrollmentOpensAt) < new Date(v.enrollmentClosesAt),
      { message: 'registration must open before it closes', path: ['enrollmentClosesAt'] },
    );

export const createCohortSchema = settingsRules(
  z.object({ ...settingsShape, courseId: uuid, schedule: scheduleSchema }).strict(),
);

export const updateCohortSchema = settingsRules(
  z.object({ ...settingsShape, status: z.enum(COHORT_STATUSES).default('ACTIVE') }).strict(),
);

export const enrollmentSwitchSchema = z.object({ open: z.boolean() }).strict();

export const sessionUpdateSchema = z
  .object({ startsAt: instant, minutes: z.number().int().min(15).max(480) })
  .strict();

export const cohortListQuerySchema = z.object({
  courseId: uuid.optional().catch(undefined),
});

/** Public course filter by availability; junk values are ignored. */
export const availabilityFilter = z.enum(AVAILABILITIES).optional().catch(undefined);

export type CreateCohortInput = z.infer<typeof createCohortSchema>;
export type UpdateCohortInput = z.infer<typeof updateCohortSchema>;
export type ScheduleInput = z.infer<typeof scheduleSchema>;
