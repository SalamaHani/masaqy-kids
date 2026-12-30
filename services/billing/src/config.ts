import { baseEnvSchema, loadConfig } from '@masaqy/nest-common';
import { z } from 'zod';

export const billingEnvSchema = baseEnvSchema
  .extend({
    PORT: z.coerce.number().int().default(4003),
    DATABASE_URL: z.string().url(),
    /** access tokens are checked with identity's public keys; children are looked up there */
    IDENTITY_URL: z.string().url(),
    /** seats are held, confirmed and released in the catalog & LMS service */
    LMS_URL: z.string().url(),
    /** shared secret for /internal/* calls (same value in every service) */
    INTERNAL_API_KEY: z.string().min(32),
    /** domain events go out through RabbitMQ (ADR 0017); unset = they wait in the outbox */
    RABBITMQ_URL: z.string().url().optional(),

    /** https://api.moyasar.com/v1 in production; the local test stub during development */
    MOYASAR_API_URL: z.string().url().default('https://api.moyasar.com/v1'),
    /** sk_test_... or sk_live_...; never sent to the browser */
    MOYASAR_SECRET_KEY: z.string().regex(/^sk_(test|live)_\w+$/, 'must be a Moyasar secret key'),
    /** the secret token set on the webhook in the Moyasar dashboard */
    MOYASAR_WEBHOOK_SECRET: z.string().min(16),

    /** the website, where Moyasar sends the payer back to */
    PUBLIC_WEB_URL: z.string().url(),
    /** minutes a seat is held while the parent pays */
    CHECKOUT_HOLD_MINUTES: z.coerce.number().int().min(10).max(120).default(30),
    /** version label stored with every accepted checkout */
    TERMS_VERSION: z.string().default('2026-11'),
    SWAGGER_ENABLED: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => v === 'true'),
  })
  // a live key outside production, or a test key in production, is a configuration mistake
  .refine((c) => (c.NODE_ENV === 'production') === c.MOYASAR_SECRET_KEY.startsWith('sk_live_'), {
    message: 'use sk_live_ keys only in production, sk_test_ keys everywhere else',
    path: ['MOYASAR_SECRET_KEY'],
  });

export type BillingConfig = z.infer<typeof billingEnvSchema>;
export const BILLING_CONFIG = Symbol('BILLING_CONFIG');

export function loadBillingConfig(env = process.env): BillingConfig {
  return loadConfig(billingEnvSchema, env);
}
