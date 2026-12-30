import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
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
  BOOK_COLORED_MAX_BYTES,
  BOOK_PAGES,
  FACE_PHOTO_MAX_BYTES,
  type AccessTokenClaims,
} from '@masaqy/contracts';
import { Auth, ChildOnly } from '@masaqy/nest-common';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { Ctx, type RequestContext } from '../common';
import { renderBookPdf } from './book-pdf';
import { BooksService, type StoredImage } from './books.service';

type JsonBody = Record<string, unknown>;

const upload = (maxBytes: number) =>
  UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: maxBytes, files: 1, fields: 2 },
    }),
  );

function pageNumber(n: number): number {
  if (n < 1 || n > BOOK_PAGES) throw new BadRequestException('Page not found.');
  return n;
}

const asciiName = (name: string, ext: string) =>
  `${name.replace(/[^A-Za-z0-9 _-]/g, '').trim() || 'coloring-book'}.${ext}`;

function sendImage(res: Response, img: StoredImage, download: boolean) {
  res.setHeader('Content-Type', img.contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  if (img.contentLength) res.setHeader('Content-Length', String(img.contentLength));
  const ext = img.contentType.split('/')[1] === 'jpeg' ? 'jpg' : img.contentType.split('/')[1]!;
  res.setHeader(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename="${asciiName(img.fileName, ext)}"; filename*=UTF-8''${encodeURIComponent(`${img.fileName}.${ext}`)}`,
  );
  img.body.pipe(res);
}

// ---------- the child: coloring books ----------

@ApiTags('play')
@ApiBearerAuth()
@ChildOnly()
@Controller('play/books')
export class BooksController {
  constructor(private readonly books: BooksService) {}

  @Get()
  home(@Auth() me: AccessTokenClaims) {
    return this.books.home(me);
  }

  @Post()
  create(@Auth() me: AccessTokenClaims, @Body() body: JsonBody) {
    return this.books.create(me, body);
  }

  @Get(':id')
  get(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.books.get(me, id);
  }

  @Patch(':id')
  rename(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: JsonBody,
  ) {
    return this.books.rename(me, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Auth() me: AccessTokenClaims, @Param('id', ParseUUIDPipe) id: string) {
    return this.books.remove(me, id);
  }

  /** Redraws one page, optionally with a new description. */
  @Post(':id/pages/:n/redraw')
  @HttpCode(200)
  redraw(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('n', ParseIntPipe) n: number,
    @Body() body: JsonBody,
  ) {
    return this.books.redraw(me, id, pageNumber(n), body);
  }

  @Get(':id/pages/:n/image')
  async image(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('n', ParseIntPipe) n: number,
    @Query('colored') colored: string | undefined,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ) {
    sendImage(
      res,
      await this.books.pageImage(me, id, pageNumber(n), colored === '1'),
      download === '1',
    );
  }

  /** The child's coloured version of a page, a PNG from the canvas. */
  @Put(':id/pages/:n/colored')
  @ApiConsumes('multipart/form-data')
  @upload(BOOK_COLORED_MAX_BYTES)
  colored(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('n', ParseIntPipe) n: number,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.books.saveColored(me, id, pageNumber(n), file);
  }

  @Get(':id/pdf')
  async pdf(
    @Auth() me: AccessTokenClaims,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('colored') colored: string | undefined,
    @Res() res: Response,
  ) {
    const content = await this.books.pdfContent(me, id, colored === '1');
    const pdf = await renderBookPdf(content);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Content-Length', String(pdf.length));
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiName(content.title, 'pdf')}"; filename*=UTF-8''${encodeURIComponent(`${content.title}.pdf`)}`,
    );
    res.end(pdf);
  }
}

// ---------- the parent: the child's photo for the books ----------

@ApiTags('activity-log')
@ApiBearerAuth()
@Controller('activity-log/faces')
export class FacesController {
  constructor(private readonly books: BooksService) {}

  @Get(':childId')
  status(@Auth() me: AccessTokenClaims, @Param('childId', ParseUUIDPipe) childId: string) {
    return this.books.faceStatus(me.sub, childId);
  }

  @Put(':childId')
  @ApiConsumes('multipart/form-data')
  @upload(FACE_PHOTO_MAX_BYTES)
  set(
    @Auth() me: AccessTokenClaims,
    @Param('childId', ParseUUIDPipe) childId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Ctx() ctx: RequestContext,
  ) {
    return this.books.setFace(me.sub, childId, file, ctx);
  }

  @Delete(':childId')
  @HttpCode(204)
  remove(
    @Auth() me: AccessTokenClaims,
    @Param('childId', ParseUUIDPipe) childId: string,
    @Ctx() ctx: RequestContext,
  ) {
    return this.books.removeFace(me.sub, childId, ctx);
  }

  @Get(':childId/image')
  async image(
    @Auth() me: AccessTokenClaims,
    @Param('childId', ParseUUIDPipe) childId: string,
    @Res() res: Response,
  ) {
    sendImage(res, await this.books.faceImage(me.sub, childId), false);
  }
}
