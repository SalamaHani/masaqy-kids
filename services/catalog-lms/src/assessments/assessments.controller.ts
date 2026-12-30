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
import { SUBMISSION_FILE_MAX_BYTES, type AccessTokenClaims } from '@masaqy/contracts';
import { Auth, ChildOnly, RequirePermissions } from '@masaqy/nest-common';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { Ctx, type RequestContext } from '../common';
import { safeRange } from '../lessons/lesson-storage';
import { sendFile } from '../lessons/lessons.controller';
import { AssignmentService } from './assignment.service';
import { QuizService } from './quiz.service';

type JsonBody = Record<string, unknown>;

@ApiTags('admin quizzes')
@ApiBearerAuth()
@Controller('admin/catalog/lessons')
@RequirePermissions('lessons.manage')
export class AdminQuizController {
  constructor(private readonly quizzes: QuizService) {}

  @Get(':id/quiz')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.quizzes.adminGet(id);
  }

  @Put(':id/quiz')
  save(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.quizzes.save(id, body, me.sub, ctx);
  }
}

/**
 * Assignments for staff. No permission on the class: the service allows an admin (lessons.manage)
 * or the trainer assigned to the group (cohorts.teach), and refuses everyone else.
 */
@ApiTags('admin assignments')
@ApiBearerAuth()
@Controller('admin/catalog')
export class AdminAssignmentController {
  constructor(private readonly assignments: AssignmentService) {}

  @Get('cohorts/:id/assignments')
  list(@Param('id', ParseUUIDPipe) id: string, @Auth() me: AccessTokenClaims) {
    return this.assignments.list(me, id);
  }

  @Post('cohorts/:id/assignments')
  create(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.assignments.create(me, id, body, ctx);
  }

  @Get('assignments/:id')
  get(@Param('id', ParseUUIDPipe) id: string, @Auth() me: AccessTokenClaims) {
    return this.assignments.get(me, id);
  }

  @Put('assignments/:id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.assignments.update(me, id, body, ctx);
  }

  @Delete('assignments/:id')
  @HttpCode(204)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    await this.assignments.remove(me, id, ctx);
  }

  @Get('assignments/:id/submissions')
  submissions(@Param('id', ParseUUIDPipe) id: string, @Auth() me: AccessTokenClaims) {
    return this.assignments.submissions(me, id);
  }

  @Post('submissions/:id/review')
  @HttpCode(200)
  review(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.assignments.review(me, id, body, ctx);
  }

  @Get('submission-files/:id')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ) {
    const { file, object } = await this.assignments.staffFile(me, id, safeRange(range));
    sendFile(res, file, object);
  }
}

/** The child's quizzes and assignments. Child tokens only. */
@ApiTags('learn')
@ApiBearerAuth()
@Controller('learn')
@ChildOnly()
export class LearnAssessmentController {
  constructor(
    private readonly quizzes: QuizService,
    private readonly assignments: AssignmentService,
  ) {}

  @Get('lessons/:id/quiz')
  quiz(@Param('id', ParseUUIDPipe) id: string, @Auth() me: AccessTokenClaims) {
    return this.quizzes.forChild(me.sub, id);
  }

  @Post('lessons/:id/quiz/attempts')
  attempt(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Auth() me: AccessTokenClaims,
  ) {
    return this.quizzes.attempt(me.sub, id, body);
  }

  @Get('lessons/:id/quiz/images/:fileId')
  async quizImage(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Auth() me: AccessTokenClaims,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ) {
    const { file, object } = await this.quizzes.image(me.sub, id, fileId, safeRange(range));
    sendFile(res, file, object);
  }

  @Get('assignments')
  assignmentList(@Auth() me: AccessTokenClaims) {
    return this.assignments.childList(me.sub);
  }

  @Get('assignments/:id')
  assignment(@Param('id', ParseUUIDPipe) id: string, @Auth() me: AccessTokenClaims) {
    return this.assignments.childGet(me.sub, id);
  }

  @Put('assignments/:id/submission')
  submit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Auth() me: AccessTokenClaims,
    @Ctx() ctx: RequestContext,
  ) {
    return this.assignments.submit(me.sub, id, body, ctx);
  }

  @Post('submission-files')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: SUBMISSION_FILE_MAX_BYTES, files: 1, fields: 1 },
    }),
  )
  upload(@UploadedFile() file: Express.Multer.File | undefined, @Auth() me: AccessTokenClaims) {
    return this.assignments.upload(me.sub, file);
  }

  @Get('submission-files/:id')
  async file(
    @Param('id', ParseUUIDPipe) id: string,
    @Auth() me: AccessTokenClaims,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ) {
    const { file, object } = await this.assignments.childFile(me.sub, id, safeRange(range));
    sendFile(res, file, object);
  }
}
