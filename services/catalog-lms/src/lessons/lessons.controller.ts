import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { LESSON_FILE_MAX_BYTES, type AccessTokenClaims } from '@masaqy/contracts';
import { Auth, ChildOnly, RequirePermissions } from '@masaqy/nest-common';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { Ctx, type RequestContext } from '../common';
import { ContentService } from './content.service';
import { EnrollmentService } from './enrollment.service';
import { LearnService } from './learn.service';
import { safeRange, type StoredObject } from './lesson-storage';

/** Streams a private file: no caching by shared caches, no type sniffing, ranges for video. */
export function sendFile(
  res: Response,
  file: { mime: string; name: string; size: number },
  object: StoredObject,
) {
  res.status(object.status);
  res.setHeader('Content-Type', file.mime);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Length', String(object.contentLength ?? file.size));
  if (object.contentRange) res.setHeader('Content-Range', object.contentRange);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  // PDFs and media open in the page; the name is percent-encoded so Arabic names survive
  res.setHeader('Content-Disposition', `inline; filename*=UTF-8''${encodeURIComponent(file.name)}`);
  object.body.pipe(res);
}

@ApiTags('admin lessons')
@ApiBearerAuth()
@Controller('admin/catalog')
@RequirePermissions('lessons.manage')
export class AdminContentController {
  constructor(private readonly content: ContentService) {}

  @Get('courses/:id/outline')
  outline(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.outline(id);
  }

  @Post('courses/:id/modules')
  createModule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.content.createModule(id, body, me.sub, ctx);
  }

  @Post('courses/:id/modules/order')
  @HttpCode(200)
  orderModules(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.content.orderModules(id, body, me.sub, ctx);
  }

  @Put('modules/:id')
  updateModule(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.content.updateModule(id, body, me.sub, ctx);
  }

  @Delete('modules/:id')
  @HttpCode(204)
  async deleteModule(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.content.deleteModule(id, me.sub, ctx);
  }

  @Post('modules/:id/lessons')
  createLesson(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.content.createLesson(id, body, me.sub, ctx);
  }

  @Post('modules/:id/lessons/order')
  @HttpCode(200)
  orderLessons(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.content.orderLessons(id, body, me.sub, ctx);
  }

  @Get('lessons/:id')
  lesson(@Param('id', ParseUUIDPipe) id: string) {
    return this.content.getLesson(id);
  }

  @Put('lessons/:id')
  updateLesson(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.content.updateLesson(id, body, me.sub, ctx);
  }

  @Delete('lessons/:id')
  @HttpCode(204)
  async deleteLesson(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.content.deleteLesson(id, me.sub, ctx);
  }

  @Get('lesson-files')
  files() {
    return this.content.files();
  }

  @Post('lesson-files')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: LESSON_FILE_MAX_BYTES, files: 1, fields: 2 },
    }),
  )
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.content.upload(file, me.sub, ctx);
  }

  /** Staff preview of a file. */
  @Get('lesson-files/:id/content')
  async fileContent(
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ) {
    const { file, object } = await this.content.openFile(id, safeRange(range));
    sendFile(res, file, object);
  }

  @Delete('lesson-files/:id')
  @HttpCode(204)
  async deleteFile(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.content.deleteFile(id, me.sub, ctx);
  }
}

@ApiTags('admin enrollments')
@ApiBearerAuth()
@Controller('admin/catalog')
export class AdminEnrollmentController {
  constructor(private readonly enrollments: EnrollmentService) {}

  @Get('cohorts/:id/enrollments')
  @RequirePermissions('enrollments.read')
  list(@Param('id', ParseUUIDPipe) id: string) {
    return this.enrollments.list(id);
  }

  @Post('cohorts/:id/enrollments')
  @RequirePermissions('enrollments.manage')
  enroll(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.enrollments.enroll(id, body, me.sub, ctx);
  }

  @Post('enrollments/:id/cancel')
  @HttpCode(204)
  @RequirePermissions('enrollments.manage')
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.enrollments.cancel(id, me.sub, ctx);
  }
}

/** The signed-in child's courses and lessons. Child tokens only. */
@ApiTags('learn')
@ApiBearerAuth()
@Controller('learn')
@ChildOnly()
export class LearnController {
  constructor(private readonly learn: LearnService) {}

  @Get('courses')
  courses(@Auth() me: AccessTokenClaims) {
    return this.learn.courses(me.sub);
  }

  @Get('dashboard')
  dashboard(@Auth() me: AccessTokenClaims) {
    return this.learn.dashboard(me.sub);
  }

  @Put('lessons/:id/position')
  position(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.learn.savePosition(me.sub, id, body);
  }

  @Get('courses/:slug')
  outline(@Auth() me: AccessTokenClaims, @Param('slug') slug: string) {
    return this.learn.outline(me.sub, slug.slice(0, 80));
  }

  @Get('lessons/:id')
  lesson(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.learn.lesson(me.sub, id);
  }

  @Post('lessons/:id/complete')
  @HttpCode(200)
  complete(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.learn.complete(me.sub, id);
  }

  @Get('lessons/:id/file')
  async file(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ) {
    const { file, object } = await this.learn.file(me.sub, id, safeRange(range));
    sendFile(res, file, object);
  }
}
