import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AccessTokenClaims } from '@masaqy/contracts';
import { Auth, RequirePermissions } from '@masaqy/nest-common';
import { Ctx, type RequestContext } from '../common';
import { CohortService } from './cohort.service';

/** Cohort management. Bodies are validated by strict zod schemas (cohort.schemas.ts). */
@ApiTags('admin catalog')
@ApiBearerAuth()
@Controller('admin/catalog/cohorts')
@RequirePermissions('catalog.manage')
export class AdminCohortController {
  constructor(private readonly cohorts: CohortService) {}

  @Get()
  list(@Query() q: Record<string, unknown>) {
    return this.cohorts.list(q);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.cohorts.get(id);
  }

  @Post()
  create(
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cohorts.create(body, me.sub, ctx);
  }

  @Put(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cohorts.update(id, body, me.sub, ctx);
  }

  @Post(':id/enrollment')
  @HttpCode(200)
  enrollment(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cohorts.setEnrollment(id, body, me.sub, ctx);
  }

  @Put(':id/schedule')
  schedule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cohorts.reschedule(id, body, me.sub, ctx);
  }

  @Patch(':id/sessions/:sessionId')
  session(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.cohorts.updateSession(id, sessionId, body, me.sub, ctx);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.cohorts.remove(id, me.sub, ctx);
  }
}
