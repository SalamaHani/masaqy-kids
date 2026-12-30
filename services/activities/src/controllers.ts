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
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import {
  ARTWORK_IMAGE_MAX_BYTES,
  TEMPLATE_SVG_MAX_BYTES,
  type AccessTokenClaims,
  type ChildActivityLog,
} from '@masaqy/contracts';
import { Auth, ChildOnly, RequirePermissions } from '@masaqy/nest-common';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { ArtworksService, type ArtworkImage } from './artworks.service';
import { CenterService } from './center.service';
import { ColoringService } from './coloring.service';
import { ResultsService } from './results.service';
import { StoriesService } from './stories.service';
import { Ctx, type RequestContext } from './common';

type JsonBody = Record<string, unknown>;

const upload = (maxBytes: number, fields: number) =>
  UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: maxBytes, files: 1, fields, fieldSize: 700_000 },
    }),
  );

function sendImage(res: Response, img: ArtworkImage, download: boolean) {
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  if (img.contentLength) res.setHeader('Content-Length', String(img.contentLength));
  res.setHeader(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename="artwork.png"; filename*=UTF-8''${encodeURIComponent(img.fileName)}`,
  );
  img.body.pipe(res);
}

// ---------- the child (Smart Center) ----------

@ApiTags('play')
@ApiBearerAuth()
@ChildOnly()
@Controller('play')
export class PlayController {
  constructor(
    private readonly center: CenterService,
    private readonly coloring: ColoringService,
    private readonly artworks: ArtworksService,
    private readonly results: ResultsService,
    private readonly stories: StoriesService,
  ) {}

  @Get('center')
  home(@Auth() me: AccessTokenClaims) {
    return this.center.home(me);
  }

  @Post('sessions')
  start(@Auth() me: AccessTokenClaims, @Body() body: JsonBody) {
    return this.center.start(me, body);
  }

  @Post('sessions/:id/finish')
  @HttpCode(200)
  finish(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
  ) {
    return this.center.finish(me, id, body);
  }

  // ----- levels, experiments and stories (Step 19) -----

  @Post('results')
  @HttpCode(200)
  result(@Auth() me: AccessTokenClaims, @Body() body: JsonBody) {
    return this.results.record(me, body);
  }

  @Get('progress/:activity')
  progress(@Auth() me: AccessTokenClaims, @Param('activity') activity: string) {
    return this.results.progress(me, activity.slice(0, 40));
  }

  @Get('stories')
  storyList(@Auth() me: AccessTokenClaims) {
    return this.stories.list(me);
  }

  @Get('stories/:id')
  story(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.stories.get(me, id);
  }

  @Get('coloring/categories')
  categories() {
    return this.coloring.categories();
  }

  @Get('coloring/categories/:slug')
  templates(@Auth() me: AccessTokenClaims, @Param('slug') slug: string) {
    return this.coloring.templates(me, slug.slice(0, 40));
  }

  @Get('coloring/templates/:id')
  template(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.coloring.template(me, id);
  }

  @Get('artworks')
  list(@Auth() me: AccessTokenClaims) {
    return this.artworks.list(me);
  }

  @Post('artworks')
  @ApiConsumes('multipart/form-data')
  @upload(ARTWORK_IMAGE_MAX_BYTES, 4)
  create(
    @Auth() me: AccessTokenClaims,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: JsonBody,
  ) {
    return this.artworks.create(me, file, body);
  }

  @Get('artworks/:id')
  get(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.artworks.get(me, id);
  }

  @Put('artworks/:id')
  @ApiConsumes('multipart/form-data')
  @upload(ARTWORK_IMAGE_MAX_BYTES, 2)
  update(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: JsonBody,
  ) {
    return this.artworks.update(me, id, file, body);
  }

  @Delete('artworks/:id')
  @HttpCode(204)
  remove(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.artworks.remove(me, id);
  }

  @Get('artworks/:id/image')
  async image(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() res: Response,
  ) {
    sendImage(res, await this.artworks.childImage(me, id), false);
  }
}

// ---------- the parent (§5.11) ----------

@ApiTags('activity-log')
@ApiBearerAuth()
@Controller('activity-log')
export class FamilyController {
  constructor(
    private readonly center: CenterService,
    private readonly artworks: ArtworksService,
  ) {}

  @Get('children/:childId')
  async log(
    @Auth() me: AccessTokenClaims,
    @Param('childId', ParseUUIDPipe) childId: string,
  ): Promise<ChildActivityLog> {
    const log = await this.center.log(me.sub, childId);
    return { ...log, artworks: await this.artworks.forParent(me.sub, childId) };
  }

  @Get('artworks/:id/image')
  async image(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    sendImage(res, await this.artworks.parentImage(me.sub, id), download === '1');
  }
}

// ---------- staff ----------

@ApiTags('admin-activities')
@ApiBearerAuth()
@RequirePermissions('activities.manage')
@Controller('admin/activities/coloring')
export class AdminColoringController {
  constructor(private readonly coloring: ColoringService) {}

  @Get('categories')
  categories() {
    return this.coloring.adminCategories();
  }

  @Post('categories')
  createCategory(
    @Auth() me: AccessTokenClaims,
    @Body() body: JsonBody,
    @Ctx() ctx: RequestContext,
  ) {
    return this.coloring.createCategory(me, body, ctx);
  }

  @Get('templates')
  templates(@Query('categoryId') categoryId?: string) {
    return this.coloring.adminTemplates({ categoryId });
  }

  @Post('templates')
  @ApiConsumes('multipart/form-data')
  @upload(TEMPLATE_SVG_MAX_BYTES, 10)
  create(
    @Auth() me: AccessTokenClaims,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: JsonBody,
    @Ctx() ctx: RequestContext,
  ) {
    return this.coloring.createTemplate(me, file, body, ctx);
  }

  @Patch('templates/:id')
  update(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Ctx() ctx: RequestContext,
  ) {
    return this.coloring.updateTemplate(me, id, body, ctx);
  }

  @Delete('templates/:id')
  @HttpCode(204)
  remove(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Ctx() ctx: RequestContext,
  ) {
    return this.coloring.deleteTemplate(me, id, ctx);
  }
}

@ApiTags('admin-activities')
@ApiBearerAuth()
@RequirePermissions('activities.manage')
@Controller('admin/activities/stories')
export class AdminStoriesController {
  constructor(private readonly stories: StoriesService) {}

  @Get()
  list() {
    return this.stories.adminList();
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.stories.adminGet(id);
  }

  @Post()
  create(@Auth() me: AccessTokenClaims, @Body() body: JsonBody, @Ctx() ctx: RequestContext) {
    return this.stories.create(me, body, ctx);
  }

  @Patch(':id')
  update(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
    @Ctx() ctx: RequestContext,
  ) {
    return this.stories.update(me, id, body, ctx);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Ctx() ctx: RequestContext,
  ) {
    return this.stories.remove(me, id, ctx);
  }
}
