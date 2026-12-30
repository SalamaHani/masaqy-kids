import { INTERNAL_KEY, InternalKeyGuard } from '@masaqy/nest-common';
import { InternalController } from './internal/internal.controller';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { createLoggerModule, HealthModule } from '@masaqy/nest-common';
import { AuditService } from './audit/audit.service';
import { AuthController, JwksController } from './auth/auth.controller';
import {
  ChildAuthController,
  ChildrenController,
  ChildSelfController,
} from './children/children.controller';
import { ChildrenService } from './children/children.service';
import { AuthService } from './auth/auth.service';
import { AccessGuard } from './auth/guards';
import { OneTimeTokenService } from './auth/one-time-token.service';
import { PasswordService } from './auth/password.service';
import { SessionService } from './auth/session.service';
import { TokenService } from './auth/token.service';
import { IDENTITY_CONFIG, type IdentityConfig } from './config';
import { MailService } from './mail/mail.service';
import { PrismaService } from './prisma/prisma.service';
import { IdentityReportController, IdentityReportService } from './reports/reports.controller';
import { AdminController, MeController } from './users/users.controller';
import { UsersService } from './users/users.service';

export function createAppModule(config: IdentityConfig) {
  // a single PrismaClient shared by the app and the readiness check
  const prisma = new PrismaService();

  @Module({
    imports: [
      createLoggerModule({
        service: 'identity',
        level: config.LOG_LEVEL,
        pretty: config.NODE_ENV === 'development',
      }),
      HealthModule.register({ checks: { database: () => prisma.$queryRaw`SELECT 1` } }),
    ],
    controllers: [
      AuthController,
      InternalController,
      ChildAuthController,
      JwksController,
      MeController,
      AdminController,
      ChildrenController,
      ChildSelfController,
      IdentityReportController,
    ],
    providers: [
      InternalKeyGuard,
      { provide: INTERNAL_KEY, useValue: config.INTERNAL_API_KEY },
      { provide: IDENTITY_CONFIG, useValue: config },
      { provide: PrismaService, useValue: prisma },
      { provide: APP_GUARD, useClass: AccessGuard },
      AuditService,
      IdentityReportService,
      AuthService,
      ChildrenService,
      MailService,
      OneTimeTokenService,
      PasswordService,
      SessionService,
      TokenService,
      UsersService,
    ],
  })
  class AppModule {}

  return AppModule;
}
