import { NotificationsReportController, NotificationsReportService } from './reports';
import { Module } from '@nestjs/common';
import { accessGuardProviders, createLoggerModule, HealthModule } from '@masaqy/nest-common';
import type { JWTVerifyGetKey } from 'jose';
import { PrismaService } from './common';
import { NOTIFICATIONS_CONFIG, type NotificationsConfig } from './config';
import { Jobs } from './jobs';
import { MAILER, smtpMailer, type Mailer } from './mailer';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { httpPeers, PEERS, type Peers } from './peers';

export interface AppOverrides {
  /** tests: verify tokens with a local key set instead of identity's JWKS */
  tokenKeys?: JWTVerifyGetKey;
  /** tests: a fake mail server and fake neighbour services */
  mailer?: Mailer;
  peers?: Peers;
}

export function createAppModule(config: NotificationsConfig, overrides: AppOverrides = {}) {
  const prisma = new PrismaService();
  let jobs: Jobs | null = null;

  @Module({
    imports: [
      createLoggerModule({
        service: 'notifications',
        level: config.LOG_LEVEL,
        pretty: config.NODE_ENV === 'development',
      }),
      HealthModule.register({
        checks: {
          database: () => prisma.$queryRaw`SELECT 1`,
          events: async () => {
            if (jobs && !jobs.healthy) throw new Error('rabbitmq unreachable');
          },
        },
      }),
    ],
    controllers: [NotificationsController, NotificationsReportController],
    providers: [
      { provide: NOTIFICATIONS_CONFIG, useValue: config },
      { provide: PrismaService, useValue: prisma },
      { provide: MAILER, useValue: overrides.mailer ?? smtpMailer(config) },
      { provide: PEERS, useValue: overrides.peers ?? httpPeers(config) },
      ...accessGuardProviders({ identityUrl: config.IDENTITY_URL, keys: overrides.tokenKeys }),
      NotificationsService,
      NotificationsReportService,
      {
        provide: Jobs,
        inject: [NotificationsService],
        useFactory: (n: NotificationsService) => (jobs = new Jobs(n, config)),
      },
    ],
  })
  class AppModule {}
  return AppModule;
}
