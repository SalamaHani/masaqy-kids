import { BillingReportController, BillingReportService } from './reports';
import { Module } from '@nestjs/common';
import { accessGuardProviders, createLoggerModule, HealthModule } from '@masaqy/nest-common';
import type { JWTVerifyGetKey } from 'jose';
import { AuditService, PrismaService } from './common';
import { BILLING_CONFIG, type BillingConfig } from './config';
import { EventsRelay } from './events';
import { httpMoyasar, MOYASAR, type MoyasarClient } from './moyasar';
import { AdminBillingController, BillingController, WebhookController } from './orders.controller';
import { OrdersService } from './orders.service';
import { httpPeers, PEERS, type Peers } from './peers';

export interface AppOverrides {
  /** tests: verify tokens with a local key set instead of identity's JWKS */
  tokenKeys?: JWTVerifyGetKey;
  /** tests: a fake Moyasar and fake neighbour services */
  moyasar?: MoyasarClient;
  peers?: Peers;
}

export function createAppModule(config: BillingConfig, overrides: AppOverrides = {}) {
  const prisma = new PrismaService();
  const relay = new EventsRelay(prisma, config.RABBITMQ_URL);

  @Module({
    imports: [
      createLoggerModule({
        service: 'billing',
        level: config.LOG_LEVEL,
        pretty: config.NODE_ENV === 'development',
      }),
      HealthModule.register({
        checks: {
          database: () => prisma.$queryRaw`SELECT 1`,
          events: async () => {
            if (!relay.healthy) throw new Error('rabbitmq unreachable');
          },
        },
      }),
    ],
    controllers: [
      BillingController,
      WebhookController,
      AdminBillingController,
      BillingReportController,
    ],
    providers: [
      { provide: BILLING_CONFIG, useValue: config },
      { provide: PrismaService, useValue: prisma },
      { provide: EventsRelay, useValue: relay },
      { provide: MOYASAR, useValue: overrides.moyasar ?? httpMoyasar(config) },
      { provide: PEERS, useValue: overrides.peers ?? httpPeers(config) },
      ...accessGuardProviders({ identityUrl: config.IDENTITY_URL, keys: overrides.tokenKeys }),
      AuditService,
      OrdersService,
      BillingReportService,
    ],
  })
  class AppModule {}
  return AppModule;
}
