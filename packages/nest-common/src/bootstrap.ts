import { INestApplication, Type, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { ProblemDetailsFilter } from './errors/problem.filter';

/**
 * Applies the platform-wide HTTP defaults. Used by bootstrapService and by e2e tests,
 * so tests run against exactly the same setup as production.
 */
export function configureApp(app: INestApplication): INestApplication {
  app.use(helmet());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true, // strip unknown fields (prevents mass assignment)
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.enableShutdownHooks();
  return app;
}

export interface BootstrapOptions {
  port: number;
}

/** Standard entry point for every NestJS service. */
export async function bootstrapService(
  rootModule: Type<unknown>,
  options: BootstrapOptions,
): Promise<INestApplication> {
  const app = await NestFactory.create(rootModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  configureApp(app);
  await app.listen(options.port);
  return app;
}
