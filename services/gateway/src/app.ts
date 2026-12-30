import { Logger as NestLogger, Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import {
  createHttpLogger,
  createLoggerModule,
  HealthModule,
  ProblemDetailsFilter,
} from '@masaqy/nest-common';
import helmet from 'helmet';
import Redis from 'ioredis';
import { Logger } from 'nestjs-pino';
import type { GatewayConfig } from './config';
import { mountDocs } from './docs';
import { createGatewayHandler } from './gateway.handler';
import { RateLimiter } from './rate-limiter';
import type { ServiceName } from './routes';
import { TokenVerifier } from './token-verifier';

export interface GatewayApp {
  app: INestApplication;
  redis: Redis;
}

/**
 * Builds the gateway. The proxy is plain Express middleware in front of Nest's router,
 * so request bodies stream straight through (no body parsing in the gateway).
 */
export async function createGateway(
  config: GatewayConfig,
  options: { logger?: boolean; redisKeyPrefix?: string } = {},
): Promise<GatewayApp> {
  const redis = new Redis(config.REDIS_URL, {
    maxRetriesPerRequest: 1,
    enableOfflineQueue: false,
    lazyConnect: true,
  });
  redis.on('error', () => undefined); // reported through the rate limiter and /health/ready
  // connect before taking traffic, otherwise the first requests would skip rate limiting
  await redis.connect().catch((err: unknown) => {
    new NestLogger('Gateway').error({ err }, 'redis unavailable at startup: rate limits fail open');
  });

  const upstreams: Record<ServiceName, string> = {
    identity: config.IDENTITY_URL,
    lms: config.LMS_URL,
    billing: config.BILLING_URL,
    notifications: config.NOTIFICATIONS_URL,
    activities: config.ACTIVITIES_URL,
  };

  @Module({
    imports: [
      createLoggerModule({
        service: 'gateway',
        level: config.LOG_LEVEL,
        pretty: config.NODE_ENV === 'development',
      }),
      HealthModule.register({
        checks: {
          redis: () => redis.ping(),
          ...Object.fromEntries(
            Object.entries(upstreams).map(([name, base]) => [
              name,
              async () => {
                const r = await fetch(new URL('/health/live', base));
                if (!r.ok) throw new Error(`${name} ${r.status}`);
              },
            ]),
          ),
        },
      }),
    ],
  })
  class GatewayModule {}

  const app = await NestFactory.create<NestExpressApplication>(GatewayModule, {
    bodyParser: false,
    bufferLogs: true,
    logger: options.logger === false ? false : undefined,
  });
  if (options.logger !== false) app.useLogger(app.get(Logger));
  app.set(
    'trust proxy',
    config.TRUSTED_PROXIES.split(',').map((s) => s.trim()),
  );
  app.use(helmet());
  // request id + access log for proxied calls (they never reach Nest's router)
  app.use(
    createHttpLogger({
      service: 'gateway',
      level: options.logger === false ? 'silent' : config.LOG_LEVEL,
      pretty: config.NODE_ENV === 'development',
    }),
  );

  const express = app.getHttpAdapter().getInstance();
  if (config.DOCS_ENABLED) mountDocs(express, upstreams);
  app.use(
    createGatewayHandler({
      config,
      limiter: new RateLimiter(redis, options.redisKeyPrefix ?? 'rl'),
      verifier: new TokenVerifier(config.IDENTITY_URL),
      upstreams,
    }),
  );
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.enableShutdownHooks();
  return { app, redis };
}

export async function startGateway(config: GatewayConfig) {
  const { app, redis } = await createGateway(config);
  app
    .getHttpAdapter()
    .getInstance()
    .on('close', () => redis.disconnect());
  await app.listen(config.PORT);
  return app;
}
