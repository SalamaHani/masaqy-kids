import { baseEnvSchema, loadConfig } from '@masaqy/nest-common';
import { z } from 'zod';

const pem = (label: string) =>
  z
    .string()
    .min(1)
    .transform((v) => (v.includes('-----BEGIN') ? v : Buffer.from(v, 'base64').toString('utf8')))
    .refine(
      (v) => v.includes(`-----BEGIN ${label}-----`),
      `must be a ${label} PEM (raw or base64)`,
    );

export const identityEnvSchema = baseEnvSchema.extend({
  PORT: z.coerce.number().int().default(4001),
  DATABASE_URL: z.string().url(),

  /** Ed25519 keys (scripts/generate-keys.mjs). Base64 of the PEM is accepted too. */
  JWT_PRIVATE_KEY: pem('PRIVATE KEY'),
  JWT_PUBLIC_KEY: pem('PUBLIC KEY'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(30),

  /**
   * Shared secret for service-to-service calls (/internal/*, never routed by the gateway).
   * Generate with: node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
   */
  INTERNAL_API_KEY: z.string().min(32),

  /** where links in emails point to (the Next.js app) */
  WEB_URL: z.string().url(),

  SMTP_HOST: z.string().min(1),
  SMTP_PORT: z.coerce.number().int(),
  SMTP_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  MAIL_FROM: z.string().min(3),

  /** version label stored when a parent accepts the terms / privacy policy */
  LEGAL_VERSION: z.string().default('2026-11'),
  /** Swagger UI at /docs (off in production unless explicitly enabled) */
  SWAGGER_ENABLED: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
});

export type IdentityConfig = z.infer<typeof identityEnvSchema>;

export const IDENTITY_CONFIG = Symbol('IDENTITY_CONFIG');

export function loadIdentityConfig(env = process.env): IdentityConfig {
  return loadConfig(identityEnvSchema, env);
}
