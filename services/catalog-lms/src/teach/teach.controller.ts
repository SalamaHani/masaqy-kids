import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AccessTokenClaims } from '@masaqy/contracts';
import { Auth, RequirePermissions } from '@masaqy/nest-common';
import { Ctx, type RequestContext } from '../common';
import { TeachService } from './teach.service';

type JsonBody = Record<string, unknown>;

/**
 * The trainer's API (ADR 0014). cohorts.teach is required; the service then limits every call
 * to the trainer's own groups (an admin, with catalog.manage, may open any group).
 */
@ApiTags('teach')
@ApiBearerAuth()
@Controller('teach')
@RequirePermissions('cohorts.teach')
export class TeachController {
  constructor(private readonly teach: TeachService) {}

  @Get('cohorts')
  cohorts(@Auth() me: AccessTokenClaims) {
    return this.teach.myCohorts(me);
  }

  @Get('cohorts/:id/report')
  report(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.teach.report(me, id);
  }

  @Get('schedule')
  schedule(@Auth() me: AccessTokenClaims, @Query() q: JsonBody) {
    return this.teach.schedule(me, q);
  }

  @Get('sessions/:id/attendance')
  sheet(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.teach.sheet(me, id);
  }

  @Put('sessions/:id/attendance')
  mark(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Ctx() ctx: RequestContext,
  ) {
    return this.teach.mark(me, id, body, ctx);
  }
}
