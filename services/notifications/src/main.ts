import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { configureApp } from '@masaqy/nest-common';
import { Logger } from 'nestjs-pino';
import { createAppModule } from './app.module';
import { loadNotificationsConfig } from './config';

async function main() {
  const config = loadNotificationsConfig();
  const app = await NestFactory.create<NestExpressApplication>(createAppModule(config), {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  app.set('trust proxy', 1); // only the gateway calls this service
  app.enableShutdownHooks();
  configureApp(app);
  if (config.SWAGGER_ENABLED || config.NODE_ENV !== 'production') {
    const doc = new DocumentBuilder()
      .setTitle('MASAQY Kids — Notifications')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc));
  }
  await app.listen(config.PORT);
}

void main();
