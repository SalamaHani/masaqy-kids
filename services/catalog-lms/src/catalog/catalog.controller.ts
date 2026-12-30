import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { SLUG_PATTERN, type AccessTokenClaims } from '@masaqy/contracts';
import { Auth, Public, RequirePermissions } from '@masaqy/nest-common';
import { NotFoundException } from '@nestjs/common';
import { Ctx, type RequestContext } from '../common';
import { CatalogService } from './catalog.service';

const slugOr404 = (slug: string) => {
  if (!SLUG_PATTERN.test(slug) || slug.length > 80) throw new NotFoundException('Not found.');
  return slug;
};
const langOf = (q: Record<string, unknown>) => (q.lang === 'en' ? 'en' : 'ar');

/** Public catalog: published programs and courses only. Filters arrive as query parameters. */
@ApiTags('catalog')
@Controller('catalog')
@Public()
export class PublicCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('programs')
  programs(@Query() q: Record<string, unknown>) {
    return this.catalog.publicPrograms(q, langOf(q));
  }

  @Get('programs/:slug')
  program(@Param('slug') slug: string) {
    return this.catalog.publicProgram(slugOr404(slug));
  }

  @Get('courses')
  courses(@Query() q: Record<string, unknown>) {
    return this.catalog.publicCourses(q, langOf(q));
  }

  @Get('courses/:slug')
  course(@Param('slug') slug: string) {
    return this.catalog.publicCourse(slugOr404(slug));
  }

  @Get('cohorts/:id')
  cohort(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.publicCohortDetail(id);
  }
}

/** Bodies are validated by strict zod schemas in the service (catalog.schemas.ts). */
@ApiTags('admin catalog')
@ApiBearerAuth()
@Controller('admin/catalog')
@RequirePermissions('catalog.manage')
export class AdminCatalogController {
  constructor(private readonly catalog: CatalogService) {}

  @Get('programs')
  programs() {
    return this.catalog.adminPrograms();
  }

  @Get('programs/:id')
  program(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.adminProgram(id);
  }

  @Post('programs')
  createProgram(
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.catalog.createProgram(body, me.sub, ctx);
  }

  @Put('programs/:id')
  updateProgram(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.catalog.updateProgram(id, body, me.sub, ctx);
  }

  @Delete('programs/:id')
  @HttpCode(204)
  async deleteProgram(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.catalog.deleteProgram(id, me.sub, ctx);
  }

  @Get('courses')
  courses(@Query('programId') programId?: string) {
    return this.catalog.adminCourses(
      programId && /^[0-9a-f-]{36}$/.test(programId) ? programId : undefined,
    );
  }

  @Get('courses/:id')
  course(@Param('id', ParseUUIDPipe) id: string) {
    return this.catalog.adminCourse(id);
  }

  @Post('courses')
  createCourse(
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.catalog.createCourse(body, me.sub, ctx);
  }

  @Put('courses/:id')
  updateCourse(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.catalog.updateCourse(id, body, me.sub, ctx);
  }

  @Delete('courses/:id')
  @HttpCode(204)
  async deleteCourse(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.catalog.deleteCourse(id, me.sub, ctx);
  }
}
