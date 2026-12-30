import { ActivitiesReportController, ActivitiesReportService } from './reports';
import { Module } from '@nestjs/common';
import { accessGuardProviders, createLoggerModule, HealthModule } from '@masaqy/nest-common';
import type { JWTVerifyGetKey } from 'jose';
import { ArtworksService } from './artworks.service';
import { BooksController, FacesController } from './books/books.controller';
import { BooksService } from './books/books.service';
import { IMAGE_AI, openAiImages, type ImageAi } from './books/image-ai';
import { CenterService } from './center.service';
import { ColoringService } from './coloring.service';
import { AuditService, PrismaService } from './common';
import { ACTIVITIES_CONFIG, type ActivitiesConfig } from './config';
import {
  AdminColoringController,
  AdminStoriesController,
  FamilyController,
  PlayController,
} from './controllers';
import { ResultsService } from './results.service';
import { StoriesService } from './stories.service';
import { httpPeers, PEERS, type Peers } from './peers';
import { Seeder } from './seed';
import { ARTWORK_STORAGE, s3ArtworkStorage, type ArtworkStorage } from './storage';

export interface AppOverrides {
  /** tests: verify tokens with a local key set instead of identity's JWKS */
  tokenKeys?: JWTVerifyGetKey;
  /** tests: in-memory storage and fake neighbours */
  storage?: ArtworkStorage;
  peers?: Peers;
  /** tests: a fake drawing service */
  imageAi?: ImageAi;
}

export function createAppModule(config: ActivitiesConfig, overrides: AppOverrides = {}) {
  const prisma = new PrismaService();
  const storage = overrides.storage ?? s3ArtworkStorage(config);

  @Module({
    imports: [
      createLoggerModule({
        service: 'activities',
        level: config.LOG_LEVEL,
        pretty: config.NODE_ENV === 'development',
      }),
      HealthModule.register({
        checks: {
          database: () => prisma.$queryRaw`SELECT 1`,
          storage: () => storage.ping(),
        },
      }),
    ],
    controllers: [
      PlayController,
      FamilyController,
      AdminColoringController,
      AdminStoriesController,
      ActivitiesReportController,
      BooksController,
      FacesController,
    ],
    providers: [
      { provide: ACTIVITIES_CONFIG, useValue: config },
      { provide: PrismaService, useValue: prisma },
      { provide: ARTWORK_STORAGE, useValue: storage },
      { provide: PEERS, useValue: overrides.peers ?? httpPeers(config) },
      { provide: IMAGE_AI, useValue: overrides.imageAi ?? openAiImages(config) },
      ...accessGuardProviders({ identityUrl: config.IDENTITY_URL, keys: overrides.tokenKeys }),
      AuditService,
      Seeder,
      CenterService,
      ColoringService,
      ArtworksService,
      ResultsService,
      StoriesService,
      ActivitiesReportService,
      BooksService,
    ],
  })
  class AppModule {}
  return AppModule;
}
