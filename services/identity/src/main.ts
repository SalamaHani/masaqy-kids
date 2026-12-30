import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { configureApp } from '@masaqy/nest-common';
import { Logger } from 'nestjs-pino';
import { createAppModule } from './app.module';
import { loadIdentityConfig } from './config';

async function main() {
  const config = loadIdentityConfig();
  const app = await NestFactory.create<NestExpressApplication>(createAppModule(config), {
    bufferLogs: true,
  });
  app.useLogger(app.get(Logger));
  // the gateway (Step 5) is the only caller in production; trust its X-Forwarded-For
  app.set('trust proxy', 1);
  configureApp(app);

  if (config.SWAGGER_ENABLED || config.NODE_ENV !== 'production') {
    const doc = new DocumentBuilder()
      .setTitle('MASAQY Kids — Identity service')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, doc));
  }

  await app.listen(config.PORT);
}

void main();
