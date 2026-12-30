import { INTERNAL_KEY, InternalKeyGuard } from '@masaqy/nest-common';
import { InternalSeatController } from './lessons/seat.controller';
import {
  InternalMembershipController,
  InternalSessionsController,
} from './lessons/sessions-internal.controller';
import { EventsRelay } from './events';
import { SeatService } from './lessons/seat.service';
import {
  AdminCertificatesController,
  AdminGalleryController,
  FamilyShowcaseController,
  LearnShowcaseController,
  PublicShowcaseController,
  TeachCertificatesController,
} from './certificates/showcase.controller';
import { CertificatesService } from './certificates/certificates.service';
import { LmsReportController, LmsReportService } from './reports/reports';
import { AdminSupportController, SupportController, SupportService } from './support/support';
import { httpIdentityClient, IDENTITY_CLIENT, type IdentityClient } from './identity-client';
import { PROJECT_STORAGE, ProjectsService } from './projects/projects.service';
import { TeachController } from './teach/teach.controller';
import { TeachService } from './teach/teach.service';
import { Module } from '@nestjs/common';
import { accessGuardProviders, createLoggerModule, HealthModule } from '@masaqy/nest-common';
import type { JWTVerifyGetKey } from 'jose';
import { AdminCatalogController, PublicCatalogController } from './catalog/catalog.controller';
import { CatalogService } from './catalog/catalog.service';
import { AdminCohortController } from './catalog/cohort.controller';
import { CohortService } from './catalog/cohort.service';
import { AdminCmsController, PublicCmsController } from './cms/cms.controller';
import { CmsService } from './cms/cms.service';
import { AuditService, PrismaService } from './common';
import { LMS_CONFIG, type LmsConfig } from './config';
import {
  AdminFormsController,
  FormsService,
  PublicFormsController,
} from './forms/forms.controller';
import { AdminMediaController, PublicMediaController } from './media/media.controller';
import { MEDIA_STORAGE, MediaService, s3Storage, type MediaStorage } from './media/media.service';
import { ContentService } from './lessons/content.service';
import { EnrollmentService } from './lessons/enrollment.service';
import { LearnService } from './lessons/learn.service';
import {
  LESSON_STORAGE,
  SUBMISSION_STORAGE,
  s3LessonStorage,
  type LessonStorage,
} from './lessons/lesson-storage';
import {
  AdminAssignmentController,
  AdminQuizController,
  LearnAssessmentController,
} from './assessments/assessments.controller';
import { AssignmentService } from './assessments/assignment.service';
import { QuizService } from './assessments/quiz.service';
import {
  AdminContentController,
  AdminEnrollmentController,
  LearnController,
} from './lessons/lessons.controller';

export interface AppOverrides {
  /** tests: verify tokens with a local key set instead of identity's JWKS */
  tokenKeys?: JWTVerifyGetKey;
  storage?: MediaStorage;
  lessonStorage?: LessonStorage;
  submissionStorage?: LessonStorage;
  projectStorage?: LessonStorage;
  /** tests: a fake identity (children's names and consents) */
  identity?: IdentityClient;
}

export function createAppModule(config: LmsConfig, overrides: AppOverrides = {}) {
  const prisma = new PrismaService();
  const storage = overrides.storage ?? s3Storage(config);
  const lessonStorage = overrides.lessonStorage ?? s3LessonStorage(config);
  const submissionStorage =
    overrides.submissionStorage ?? s3LessonStorage(config, config.S3_SUBMISSION_BUCKET);
  const projectStorage =
    overrides.projectStorage ?? s3LessonStorage(config, config.S3_PROJECT_BUCKET);
  const identity = overrides.identity ?? httpIdentityClient(config);
  const relay = new EventsRelay(prisma, config.RABBITMQ_URL);

  @Module({
    imports: [
      createLoggerModule({
        service: 'catalog-lms',
        level: config.LOG_LEVEL,
        pretty: config.NODE_ENV === 'development',
      }),
      HealthModule.register({
        checks: {
          database: () => prisma.$queryRaw`SELECT 1`,
          storage: () => storage.ping(),
          lessonStorage: () => lessonStorage.ping(),
          submissionStorage: () => submissionStorage.ping(),
          projectStorage: () => projectStorage.ping(),
          events: async () => {
            if (!relay.healthy) throw new Error('rabbitmq unreachable');
          },
        },
      }),
    ],
    controllers: [
      PublicCmsController,
      PublicCatalogController,
      AdminCatalogController,
      AdminCohortController,
      AdminContentController,
      AdminEnrollmentController,
      LearnController,
      AdminQuizController,
      AdminAssignmentController,
      LearnAssessmentController,
      AdminCmsController,
      PublicMediaController,
      AdminMediaController,
      PublicFormsController,
      AdminFormsController,
      SupportController,
      AdminSupportController,
      LmsReportController,
      TeachController,
      PublicShowcaseController,
      FamilyShowcaseController,
      LearnShowcaseController,
      TeachCertificatesController,
      AdminCertificatesController,
      AdminGalleryController,
      InternalSeatController,
      InternalSessionsController,
      InternalMembershipController,
    ],
    providers: [
      TeachService,
      { provide: LMS_CONFIG, useValue: config },
      { provide: PrismaService, useValue: prisma },
      { provide: EventsRelay, useValue: relay },
      { provide: MEDIA_STORAGE, useValue: storage },
      { provide: LESSON_STORAGE, useValue: lessonStorage },
      { provide: SUBMISSION_STORAGE, useValue: submissionStorage },
      { provide: PROJECT_STORAGE, useValue: projectStorage },
      { provide: IDENTITY_CLIENT, useValue: identity },
      CertificatesService,
      ProjectsService,
      SeatService,
      InternalKeyGuard,
      { provide: INTERNAL_KEY, useValue: config.INTERNAL_API_KEY },
      ...accessGuardProviders({ identityUrl: config.IDENTITY_URL, keys: overrides.tokenKeys }),
      AuditService,
      CatalogService,
      CohortService,
      ContentService,
      EnrollmentService,
      LearnService,
      QuizService,
      AssignmentService,
      CmsService,
      FormsService,
      SupportService,
      LmsReportService,
      MediaService,
    ],
  })
  class AppModule {}
  return AppModule;
}
