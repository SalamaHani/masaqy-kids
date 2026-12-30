import { baseEnvSchema, loadConfig } from '@masaqy/nest-common';
import { z } from 'zod';

export const activitiesEnvSchema = baseEnvSchema.extend({
  PORT: z.coerce.number().int().default(4004),
  DATABASE_URL: z.string().url(),
  /** access tokens are checked with identity's public keys; parents own children there */
  IDENTITY_URL: z.string().url(),
  /** who has a place in a group (members-only coloring templates) */
  LMS_URL: z.string().url(),
  /** shared secret for /internal/* calls (same value in every service) */
  INTERNAL_API_KEY: z.string().min(32),
  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  S3_ARTWORK_BUCKET: z.string().default('artwork'),
  /** coloring book maker: without a key the books cannot be drawn (the rest still works) */
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_BASE_URL: z.string().url().default('https://api.openai.com/v1'),
  OPENAI_IMAGE_MODEL: z.string().default('gpt-image-1'),
  OPENAI_IMAGE_QUALITY: z.enum(['low', 'medium', 'high']).default('medium'),
  /** pages drawn at the same time (each call takes 20–90 seconds) */
  BOOK_DRAW_CONCURRENCY: z.coerce.number().int().min(1).max(4).default(2),
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export type ActivitiesConfig = z.infer<typeof activitiesEnvSchema>;
export const ACTIVITIES_CONFIG = Symbol('ACTIVITIES_CONFIG');

export function loadActivitiesConfig(env = process.env): ActivitiesConfig {
  return loadConfig(activitiesEnvSchema, env);
}
