import { baseEnvSchema, loadConfig } from '@masaqy/nest-common';
import { z } from 'zod';

const bool = (def: 'true' | 'false') =>
  z
    .enum(['true', 'false'])
    .default(def)
    .transform((v) => v === 'true');

export const gatewayEnvSchema = baseEnvSchema.extend({
  PORT: z.coerce.number().int().default(4000),
  REDIS_URL: z.string().url(),
  IDENTITY_URL: z.string().url(),
  LMS_URL: z.string().url(),
  BILLING_URL: z.string().url(),
  NOTIFICATIONS_URL: z.string().url(),
  ACTIVITIES_URL: z.string().url(),

  /**
   * Which callers may set X-Forwarded-For (Express "trust proxy" syntax).
   * Default: loopback and private networks, i.e. the Next.js server and Docker/K8s peers.
   */
  TRUSTED_PROXIES: z.string().default('loopback, linklocal, uniquelocal'),

  RATE_LIMIT_ENABLED: bool('true'),
  /** timeout for one upstream call */
  UPSTREAM_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
  /** largest request body the gateway accepts (uploads go straight to storage via signed URLs) */
  MAX_BODY_BYTES: z.coerce.number().int().default(1_048_576),

  DOCS_ENABLED: bool('false'),
});

export type GatewayConfig = z.infer<typeof gatewayEnvSchema>;
export const GATEWAY_CONFIG = Symbol('GATEWAY_CONFIG');

export function loadGatewayConfig(env = process.env): GatewayConfig {
  return loadConfig(gatewayEnvSchema, env);
}
