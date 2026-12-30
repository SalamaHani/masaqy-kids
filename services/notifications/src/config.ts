import { baseEnvSchema, loadConfig } from '@masaqy/nest-common';
import { z } from 'zod';

export const notificationsEnvSchema = baseEnvSchema.extend({
  PORT: z.coerce.number().int().default(4005),
  DATABASE_URL: z.string().url(),
  /** access tokens are checked with identity's public keys; addresses are looked up there */
  IDENTITY_URL: z.string().url(),
  /** upcoming sessions for reminders */
  LMS_URL: z.string().url(),
  /** shared secret for /internal/* calls (same value in every service) */
  INTERNAL_API_KEY: z.string().min(32),
  /** domain events arrive through RabbitMQ (ADR 0017); unset = no consumer (tests) */
  RABBITMQ_URL: z.string().url().optional(),

  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int(),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().min(3),
  /** the website: links in emails */
  PUBLIC_WEB_URL: z.string().url(),
  /** who hears about new contact and partnership forms (comma-separated) */
  TEAM_ALERT_EMAILS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean),
    )
    .pipe(z.array(z.string().email())),
  /** hours before a session that parents get a reminder */
  REMINDER_HOURS_BEFORE: z.coerce.number().int().min(1).max(48).default(24),
  /** tests turn the background loops off and drive them by hand */
  BACKGROUND_JOBS: z
    .enum(['true', 'false'])
    .default('true')
    .transform((v) => v === 'true'),
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export type NotificationsConfig = z.infer<typeof notificationsEnvSchema>;
export const NOTIFICATIONS_CONFIG = Symbol('NOTIFICATIONS_CONFIG');

export function loadNotificationsConfig(env = process.env): NotificationsConfig {
  return loadConfig(notificationsEnvSchema, env);
}
