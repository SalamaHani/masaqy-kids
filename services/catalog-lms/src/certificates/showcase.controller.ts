import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { PROJECT_IMAGE_MAX_BYTES, type AccessTokenClaims } from '@masaqy/contracts';
import { Auth, ChildOnly, Public, RequirePermissions } from '@masaqy/nest-common';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { Ctx, type RequestContext } from '../common';
import type { StoredObject } from '../lessons/lesson-storage';
import { ProjectsService } from '../projects/projects.service';
import { CertificatesService } from './certificates.service';

type JsonBody = Record<string, unknown>;

function sendPdf(res: Response, code: string, pdf: Buffer) {
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Length', String(pdf.length));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="masaqy-kids-certificate-${code}.pdf"`);
  res.end(pdf);
}

/** Children's photos are never cached by shared caches, and not kept once consent may change. */
function sendPhoto(res: Response, photo: StoredObject & { mime: string; size: number }) {
  res.status(200);
  res.setHeader('Content-Type', photo.mime);
  res.setHeader('Content-Length', String(photo.contentLength ?? photo.size));
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  photo.body.pipe(res);
}

const photoUpload = () =>
  UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: PROJECT_IMAGE_MAX_BYTES, files: 1, fields: 1 },
    }),
  );

// ---------- the public ----------

@ApiTags('showcase')
@Controller('catalog')
@Public()
export class PublicShowcaseController {
  constructor(
    private readonly certificates: CertificatesService,
    private readonly projects: ProjectsService,
  ) {}

  @Get('certificates/:code')
  verify(@Param('code') code: string, @Query('name') name?: string) {
    return this.certificates.verify(code, name);
  }

  @Get('projects')
  list(@Query() q: JsonBody) {
    return this.projects.publicList(q);
  }

  @Get('projects/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.projects.publicGet(id);
  }

  @Get('projects/:id/images/:imageId')
  async image(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Res() res: Response,
  ) {
    sendPhoto(res, await this.projects.publicImage(id, imageId));
  }
}

// ---------- the parent ("family": a signed-in adult, scoped to their own children) ----------

@ApiTags('family')
@ApiBearerAuth()
@Controller('family')
export class FamilyShowcaseController {
  constructor(
    private readonly certificates: CertificatesService,
    private readonly projects: ProjectsService,
  ) {}

  @Get('certificates')
  certificatesList(@Auth() me: AccessTokenClaims) {
    return this.certificates.forParent(me.sub);
  }

  @Get('certificates/:id/pdf')
  async pdf(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { code, pdf } = await this.certificates.pdf({ parentId: me.sub }, id);
    sendPdf(res, code, pdf);
  }

  @Get('projects')
  projectsList(@Auth() me: AccessTokenClaims) {
    return this.projects.forParent(me.sub);
  }

  @Delete('projects/:id')
  @HttpCode(200)
  withdraw(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Ctx() ctx: RequestContext,
  ) {
    return this.projects.withdraw(me.sub, id, ctx);
  }

  @Get('project-images/:id')
  async image(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    sendPhoto(res, await this.projects.parentImage(me.sub, id));
  }
}

// ---------- the child ----------

@ApiTags('learn')
@ApiBearerAuth()
@Controller('learn')
@ChildOnly()
export class LearnShowcaseController {
  constructor(
    private readonly certificates: CertificatesService,
    private readonly projects: ProjectsService,
  ) {}

  @Get('certificates')
  certificatesList(@Auth() me: AccessTokenClaims) {
    return this.certificates.forChild(me.sub);
  }

  @Get('certificates/:id/pdf')
  async pdf(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { code, pdf } = await this.certificates.pdf({ childId: me.sub }, id);
    sendPdf(res, code, pdf);
  }

  @Get('projects')
  projectsList(@Auth() me: AccessTokenClaims) {
    return this.projects.forChild(me.sub);
  }

  @Post('projects')
  create(@Auth() me: AccessTokenClaims, @Body() body: JsonBody, @Ctx() ctx: RequestContext) {
    return this.projects.create(me, body, ctx);
  }

  @Post('project-images')
  @ApiConsumes('multipart/form-data')
  @photoUpload()
  upload(@UploadedFile() file: Express.Multer.File | undefined, @Auth() me: AccessTokenClaims) {
    return this.projects.upload(me.sub, file);
  }

  @Get('project-images/:id')
  async image(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    sendPhoto(res, await this.projects.childImage(me.sub, id));
  }
}

// ---------- staff ----------

/** Certificates for the group's trainer (or an admin): issue, and download for printing. */
@ApiTags('teach')
@ApiBearerAuth()
@Controller('teach')
@RequirePermissions('cohorts.teach')
export class TeachCertificatesController {
  constructor(private readonly certificates: CertificatesService) {}

  @Post('cohorts/:id/certificates')
  @HttpCode(200)
  issue(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Ctx() ctx: RequestContext,
  ) {
    return this.certificates.issue(me, id, body, ctx);
  }

  @Get('certificates/:id/pdf')
  async pdf(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    const { code, pdf } = await this.certificates.pdf({ staff: me }, id);
    sendPdf(res, code, pdf);
  }
}

@ApiTags('admin certificates')
@ApiBearerAuth()
@Controller('admin/catalog/certificates')
@RequirePermissions('catalog.manage')
export class AdminCertificatesController {
  constructor(private readonly certificates: CertificatesService) {}

  @Get()
  list(@Query() q: JsonBody) {
    return this.certificates.adminList(q);
  }

  @Post(':id/revoke')
  @HttpCode(200)
  revoke(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Ctx() ctx: RequestContext,
  ) {
    return this.certificates.revoke(me, id, body, ctx);
  }
}

@ApiTags('admin gallery')
@ApiBearerAuth()
@Controller('admin/catalog/gallery')
@RequirePermissions('gallery.moderate')
export class AdminGalleryController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list(@Query() q: JsonBody) {
    return this.projects.adminList(q);
  }

  @Get('images/:id')
  async image(@Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    sendPhoto(res, await this.projects.staffImage(id));
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.projects.adminGet(id);
  }

  @Post(':id/review')
  @HttpCode(200)
  review(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Ctx() ctx: RequestContext,
  ) {
    return this.projects.review(me, id, body, ctx);
  }
}
