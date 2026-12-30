import {
  DELIVERY_MODES,
  INTERESTS,
  LEVELS,
  MAX_CATALOG_AGE,
  MIN_CATALOG_AGE,
  SLUG_PATTERN,
} from '@masaqy/contracts';
import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max);
/** Arabic required (Arabic-first), English optional and falls back to Arabic on the site. */
const loc = (max: number, required = true) =>
  z
    .object({
      ar: required ? text(max).min(1, 'Arabic text is required') : text(max),
      en: text(max),
    })
    .strict();
const age = z.number().int().min(MIN_CATALOG_AGE).max(MAX_CATALOG_AGE);
const slug = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(SLUG_PATTERN, 'slug: lowercase latin letters, digits and hyphens, like ai-school');

const ageRange = <T extends z.ZodRawShape>(shape: T) =>
  z
    .object({ ...shape, ageMin: age, ageMax: age })
    .strict()
    .refine((v) => (v as { ageMin: number }).ageMin <= (v as { ageMax: number }).ageMax, {
      message: 'ageMin must not be greater than ageMax',
      path: ['ageMin'],
    });

const pathwayStep = z
  .object({ title: loc(80), body: loc(500, false), ageMin: age.optional(), ageMax: age.optional() })
  .strict();

const programShape = {
  slug,
  field: z.enum(INTERESTS),
  level: z.enum(LEVELS).default('ALL_LEVELS'),
  name: loc(120),
  summary: loc(400),
  description: loc(6000, false).default({ ar: '', en: '' }),
  pathway: z.array(pathwayStep).max(8).default([]),
  projects: z.array(loc(150)).max(12).default([]),
  modules: z.array(loc(150)).max(30).default([]),
  tools: z.array(text(60).min(1)).max(20).default([]),
  method: loc(2000, false).default({ ar: '', en: '' }),
  requirements: loc(2000, false).default({ ar: '', en: '' }),
  totalHours: z.number().int().min(1).max(2000).nullable().default(null),
  imageId: z.string().uuid().nullable().default(null),
  featured: z.boolean().default(false),
  published: z.boolean().default(false),
  position: z.number().int().min(0).max(10_000).default(0),
};

export const createProgramSchema = ageRange(programShape);
/** Updates send the whole program (the admin form always holds every field). */
export const updateProgramSchema = createProgramSchema;
export type ProgramInput = z.infer<typeof createProgramSchema>;

const courseShape = {
  slug,
  programId: z.string().uuid(),
  level: z.enum(LEVELS),
  name: loc(120),
  summary: loc(400),
  description: loc(6000, false).default({ ar: '', en: '' }),
  objectives: z.array(loc(200)).max(20).default([]),
  skills: z.array(loc(120)).max(20).default([]),
  prerequisites: loc(1000, false).default({ ar: '', en: '' }),
  sessionsCount: z.number().int().min(1).max(200),
  sessionMinutes: z.number().int().min(15).max(480),
  durationWeeks: z.number().int().min(1).max(104),
  deliveryMode: z.enum(DELIVERY_MODES),
  /** halalas: 150.50 SAR = 15050 */
  priceHalalas: z.number().int().min(0).max(100_000_000),
  cancellationPolicy: loc(3000, false).default({ ar: '', en: '' }),
  imageId: z.string().uuid().nullable().default(null),
  featured: z.boolean().default(false),
  published: z.boolean().default(false),
  position: z.number().int().min(0).max(10_000).default(0),
};

export const createCourseSchema = ageRange(courseShape);
export const updateCourseSchema = createCourseSchema;
export type CourseInput = z.infer<typeof createCourseSchema>;

/** Query string of the public listings. Unknown values are ignored rather than rejected. */
export const listQuerySchema = z.object({
  q: text(80).optional(),
  field: z.enum(INTERESTS).optional().catch(undefined),
  level: z.enum(LEVELS).optional().catch(undefined),
  mode: z.enum(DELIVERY_MODES).optional().catch(undefined),
  /** age band "7-9": items whose age range overlaps it */
  age: z
    .string()
    .regex(/^\d{1,2}-\d{1,2}$/)
    .optional()
    .catch(undefined),
  program: slug.optional().catch(undefined),
  sort: z.enum(['featured', 'name', 'newest']).optional().catch(undefined),
});
export type ListQuery = z.infer<typeof listQuerySchema>;

export function issues(error: z.ZodError): string[] {
  return error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`);
}
