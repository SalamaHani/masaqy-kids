import { baseEnvSchema, loadConfig } from '@masaqy/nest-common';
import { z } from 'zod';

export const lmsEnvSchema = baseEnvSchema.extend({
  PORT: z.coerce.number().int().default(4002),
  DATABASE_URL: z.string().url(),
  IDENTITY_URL: z.string().url(),
  S3_ENDPOINT: z.string().url(),
  S3_REGION: z.string().default('us-east-1'),
  S3_ACCESS_KEY: z.string().min(1),
  S3_SECRET_KEY: z.string().min(1),
  S3_MEDIA_BUCKET: z.string().default('cms-media'),
  S3_LESSON_BUCKET: z.string().default('lms-media'),
  S3_SUBMISSION_BUCKET: z.string().default('submissions'),
  S3_PROJECT_BUCKET: z.string().default('projects'),
  /** shared secret for identity /internal/* (same value in both services) */
  INTERNAL_API_KEY: z.string().min(32),
  /** domain events go out through RabbitMQ (ADR 0017); unset = they wait in the outbox */
  RABBITMQ_URL: z.string().url().optional(),
  /** the public website, printed on certificates as the verification address */
  PUBLIC_WEB_URL: z.string().url().default('http://localhost:3100'),
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export type LmsConfig = z.infer<typeof lmsEnvSchema>;
export const LMS_CONFIG = Symbol('LMS_CONFIG');

export function loadLmsConfig(env = process.env): LmsConfig {
  return loadConfig(lmsEnvSchema, env);
}
