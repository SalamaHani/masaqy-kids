import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  BOOK_COLORED_MAX_BYTES,
  BOOK_IDEA_MAX,
  BOOK_PAGE_PROMPT_MAX,
  BOOK_PAGES,
  BOOK_STYLES,
  BOOK_TITLE_MAX,
  BOOKS_PER_CHILD,
  BOOKS_PER_DAY,
  FACE_PHOTO_MAX_BYTES,
  REDRAWS_PER_DAY,
  type AccessTokenClaims,
  type BookHome,
  type BookPageStatus,
  type BookStatus,
  type BookStyle,
  type BookView,
  type FacePhotoStatus,
} from '@masaqy/contracts';
import { z } from 'zod';
import type { ColoringBook, ColoringBookPage } from '../../generated/prisma';
import { CenterService, childOf, parse } from '../center.service';
import { AuditService, PrismaService, type RequestContext } from '../common';
import { ACTIVITIES_CONFIG, type ActivitiesConfig } from '../config';
import { ARTWORK_STORAGE, pngSize, type ArtworkStorage } from '../storage';
import { IMAGE_AI, ImageAiError, type ImageAi, type RefImage } from './image-ai';
import { drawPrompt, pagePrompts, type BookLang } from './prompts';

const DAY_MS = 24 * 60 * 60 * 1000;
const REDRAW_ACTION = 'book.page.redraw';

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    // plain words: no control characters (tab and newline are fine)
    .refine(
      (s) =>
        ![...s].some((ch) => {
          const c = ch.charCodeAt(0);
          return (c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 127;
        }),
      'invalid characters',
    );

const createSchema = z
  .object({
    title: text(BOOK_TITLE_MAX),
    idea: text(BOOK_IDEA_MAX),
    style: z.enum(BOOK_STYLES).default('cartoon'),
    useFace: z.boolean().default(false),
    lang: z.enum(['ar', 'en']).default('ar'),
    /** the child may rewrite the page descriptions before drawing */
    pages: z.array(text(BOOK_PAGE_PROMPT_MAX)).length(BOOK_PAGES).optional(),
  })
  .strict();

const pageSchema = z.object({ prompt: text(BOOK_PAGE_PROMPT_MAX).optional() }).strict();
const renameSchema = z.object({ title: text(BOOK_TITLE_MAX) }).strict();

type BookWithPages = ColoringBook & { pages: ColoringBookPage[] };

/** The picture formats accepted for the parent's photo, by their first bytes. */
function photoType(b: Buffer): { mime: string; ext: string } | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff)
    return { mime: 'image/jpeg', ext: 'jpg' };
  if (pngSize(b)) return { mime: 'image/png', ext: 'png' };
  if (
    b.length > 12 &&
    b.toString('latin1', 0, 4) === 'RIFF' &&
    b.toString('latin1', 8, 12) === 'WEBP'
  )
    return { mime: 'image/webp', ext: 'webp' };
  return null;
}

function bookStatus(pages: { status: string }[]): BookStatus {
  if (pages.some((p) => p.status === 'PENDING' || p.status === 'DRAWING')) return 'DRAWING';
  return pages.every((p) => p.status === 'READY') ? 'READY' : 'PARTIAL';
}

function view(b: BookWithPages): BookView {
  const pages = [...b.pages].sort((x, y) => x.n - y.n);
  return {
    id: b.id,
    title: b.title,
    idea: b.idea,
    style: b.style as BookStyle,
    useFace: b.useFace,
    status: bookStatus(pages),
    pages: pages.map((p) => ({
      n: p.n,
      prompt: p.prompt,
      status: p.status as BookPageStatus,
      version: p.version,
      hasColored: !!p.coloredKey,
      error: p.error,
    })),
    createdAt: b.createdAt.toISOString(),
    updatedAt: b.updatedAt.toISOString(),
  };
}

async function toBuffer(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const c of stream) chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c as Uint8Array));
  return Buffer.concat(chunks);
}

export interface StoredImage {
  body: Readable;
  contentLength?: number;
  contentType: string;
  fileName: string;
}

@Injectable()
export class BooksService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(BooksService.name);
  private running = 0;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly center: CenterService,
    @Inject(ARTWORK_STORAGE) private readonly storage: ArtworkStorage,
    @Inject(IMAGE_AI) private readonly ai: ImageAi,
    @Inject(ACTIVITIES_CONFIG) private readonly config: ActivitiesConfig,
  ) {}

  // ---------- the drawing queue ----------

  async onApplicationBootstrap(): Promise<void> {
    // pages cut off by a restart are drawn again
    await this.prisma.coloringBookPage.updateMany({
      where: { status: 'DRAWING' },
      data: { status: 'PENDING' },
    });
    this.kick();
  }

  onModuleDestroy(): void {
    this.stopped = true;
  }

  /** Starts workers up to the concurrency limit. Safe to call any time. */
  kick(): void {
    if (!this.ai.ready || this.stopped) return;
    while (this.running < this.config.BOOK_DRAW_CONCURRENCY) {
      this.running++;
      void this.work().finally(() => this.running--);
    }
  }

  private async work(): Promise<void> {
    while (!this.stopped) {
      const id = await this.claim().catch((err: unknown) => {
        this.logger.error({ err }, 'book queue: claim failed');
        return null;
      });
      if (!id) return;
      await this.drawPage(id).catch(async (err: unknown) => {
        this.logger.error({ err, pageId: id }, 'book queue: page failed unexpectedly');
        // never leave a page "drawing" forever: the child can ask for it again
        await this.prisma.coloringBookPage
          .updateMany({
            where: { id, status: 'DRAWING' },
            data: { status: 'FAILED', error: 'The page could not be drawn. Try again.' },
          })
          .catch(() => undefined);
      });
    }
  }

  /**
   * Takes the next page to draw. Pages 2…7 wait for page 1 of their book, because page 1 is
   * their reference picture (that is what keeps the character the same on every page).
   */
  private async claim(): Promise<string | null> {
    const rows = await this.prisma.$queryRaw<{ id: string }[]>`
      UPDATE "ColoringBookPage" SET "status" = 'DRAWING', "updatedAt" = now()
      WHERE "id" = (
        SELECT c."id" FROM "ColoringBookPage" c
        JOIN "ColoringBook" b ON b."id" = c."bookId"
        WHERE c."status" = 'PENDING'
          AND (c."n" = 1 OR NOT EXISTS (
            SELECT 1 FROM "ColoringBookPage" f
            WHERE f."bookId" = c."bookId" AND f."n" = 1 AND f."status" IN ('PENDING', 'DRAWING')))
        ORDER BY b."createdAt", c."n"
        LIMIT 1
        FOR UPDATE OF c SKIP LOCKED)
      RETURNING "id"`;
    return rows[0]?.id ?? null;
  }

  private async read(key: string): Promise<Buffer> {
    return toBuffer((await this.storage.get(key)).body);
  }

  private async drawPage(id: string): Promise<void> {
    const page = await this.prisma.coloringBookPage.findUnique({
      where: { id },
      include: { book: true },
    });
    if (!page) return;
    const { book } = page;

    const refs: RefImage[] = [];
    if (page.n > 1) {
      const first = await this.prisma.coloringBookPage.findUnique({
        where: { bookId_n: { bookId: book.id, n: 1 } },
      });
      if (first?.status === 'READY' && first.imageKey)
        refs.push({
          data: await this.read(first.imageKey),
          mimeType: 'image/png',
          name: 'page-1.png',
        });
    }
    const withFirstPage = refs.length > 0;
    let withFace = false;
    if (book.useFace) {
      const face = await this.prisma.facePhoto.findUnique({ where: { childId: book.childId } });
      if (face) {
        const ext = face.mimeType.split('/')[1] === 'jpeg' ? 'jpg' : face.mimeType.split('/')[1];
        refs.push({
          data: await this.read(face.fileKey),
          mimeType: face.mimeType,
          name: `child.${ext}`,
        });
        withFace = true;
      }
    }
    const prompt = drawPrompt({
      idea: book.idea,
      style: book.style as BookStyle,
      page: page.prompt,
      n: page.n,
      withFace,
      withFirstPage,
    });

    let png: Buffer | null = null;
    let error = 'The page could not be drawn. Try again.';
    for (let attempt = 1; attempt <= 2 && !png; attempt++) {
      try {
        png = await this.ai.draw(prompt, refs);
        if (!pngSize(png)) {
          png = null;
          error = 'The drawing service sent a broken picture.';
        }
      } catch (err) {
        const retryable = err instanceof ImageAiError ? err.retryable : true;
        error = err instanceof ImageAiError ? err.message : error;
        this.logger.warn({ pageId: id, attempt, reason: error }, 'book page: drawing failed');
        if (!retryable) break;
        if (attempt < 2) await new Promise((r) => setTimeout(r, 5000));
      }
    }

    // the book may have been deleted, or the page sent back for a redraw, while drawing
    const current = await this.prisma.coloringBookPage.findUnique({ where: { id } });
    if (!current || current.status !== 'DRAWING') return;

    if (!png) {
      await this.prisma.coloringBookPage.update({
        where: { id },
        data: { status: 'FAILED', error: error.slice(0, 200) },
      });
      return;
    }
    const key = `books/${book.id}/${page.n}-${randomUUID()}.png`;
    await this.storage.put(key, png, 'image/png');
    await this.prisma.coloringBookPage.update({
      where: { id },
      // a new picture: the old colouring no longer matches it
      data: {
        status: 'READY',
        imageKey: key,
        coloredKey: null,
        error: null,
        version: { increment: 1 },
      },
    });
    await this.removeKeys([current.imageKey, current.coloredKey]);
  }

  private async removeKeys(keys: (string | null)[]): Promise<void> {
    for (const k of keys) {
      if (!k) continue;
      await this.storage
        .remove(k)
        .catch((err: unknown) =>
          this.logger.warn({ err, key: k }, 'book: could not delete an old picture'),
        );
    }
  }

  // ---------- the child ----------

  private async own(me: AccessTokenClaims, id: string): Promise<BookWithPages> {
    const { childId } = childOf(me);
    const book = await this.prisma.coloringBook.findUnique({
      where: { id },
      include: { pages: true },
    });
    if (!book || book.childId !== childId) throw new NotFoundException('Book not found.');
    return book;
  }

  private async limits(childId: string) {
    const since = new Date(Date.now() - DAY_MS);
    const [booksToday, redrawsToday] = await Promise.all([
      this.prisma.coloringBook.count({ where: { childId, createdAt: { gte: since } } }),
      this.prisma.auditLog.count({
        where: { action: REDRAW_ACTION, actorId: childId, createdAt: { gte: since } },
      }),
    ]);
    return {
      booksLeftToday: Math.max(0, BOOKS_PER_DAY - booksToday),
      redrawsLeftToday: Math.max(0, REDRAWS_PER_DAY - redrawsToday),
    };
  }

  async home(me: AccessTokenClaims): Promise<BookHome> {
    const { childId } = childOf(me);
    const [books, face, limits] = await Promise.all([
      this.prisma.coloringBook.findMany({
        where: { childId },
        orderBy: { createdAt: 'desc' },
        include: { pages: { select: { n: true, status: true, version: true } } },
      }),
      this.prisma.facePhoto.findUnique({ where: { childId }, select: { childId: true } }),
      this.limits(childId),
    ]);
    return {
      books: books.map((b) => ({
        id: b.id,
        title: b.title,
        status: bookStatus(b.pages),
        readyPages: b.pages.filter((p) => p.status === 'READY').length,
        coverVersion: b.pages.find((p) => p.n === 1)?.version ?? 0,
        createdAt: b.createdAt.toISOString(),
      })),
      aiReady: this.ai.ready,
      hasFace: !!face,
      ...limits,
    };
  }

  async create(me: AccessTokenClaims, body: unknown): Promise<BookView> {
    const { childId, parentId } = childOf(me);
    const input = parse(createSchema, body);
    if (!this.ai.ready) throw new ServiceUnavailableException('AI drawing is not set up yet.');
    const [count, limits, face] = await Promise.all([
      this.prisma.coloringBook.count({ where: { childId } }),
      this.limits(childId),
      input.useFace
        ? this.prisma.facePhoto.findUnique({ where: { childId }, select: { childId: true } })
        : null,
    ]);
    if (count >= BOOKS_PER_CHILD)
      throw new ConflictException(`You can keep up to ${BOOKS_PER_CHILD} books. Delete one first.`);
    if (!limits.booksLeftToday)
      throw new HttpException(
        'You made enough books today. Come back tomorrow!',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    if (input.useFace && !face)
      throw new BadRequestException('Ask your parent to add your photo first.');

    const prompts = input.pages ?? pagePrompts(input.lang as BookLang);
    const book = await this.prisma.coloringBook.create({
      data: {
        childId,
        parentId,
        title: input.title,
        idea: input.idea,
        style: input.style,
        useFace: input.useFace,
        pages: { create: prompts.map((prompt, i) => ({ n: i + 1, prompt })) },
      },
      include: { pages: true },
    });
    this.kick();
    return view(book);
  }

  async get(me: AccessTokenClaims, id: string): Promise<BookView> {
    return view(await this.own(me, id));
  }

  async rename(me: AccessTokenClaims, id: string, body: unknown): Promise<BookView> {
    await this.own(me, id);
    const { title } = parse(renameSchema, body);
    const book = await this.prisma.coloringBook.update({
      where: { id },
      data: { title },
      include: { pages: true },
    });
    return view(book);
  }

  /** Redraws one page, with a new description if one is given. */
  async redraw(me: AccessTokenClaims, id: string, n: number, body: unknown): Promise<BookView> {
    const book = await this.own(me, id);
    const { prompt } = parse(pageSchema, body);
    if (!this.ai.ready) throw new ServiceUnavailableException('AI drawing is not set up yet.');
    const page = book.pages.find((p) => p.n === n);
    if (!page) throw new NotFoundException('Page not found.');
    if (page.status === 'PENDING' || page.status === 'DRAWING')
      throw new ConflictException('This page is still being drawn.');
    const { redrawsLeftToday } = await this.limits(book.childId);
    if (!redrawsLeftToday)
      throw new HttpException(
        'You redrew enough pages today. Come back tomorrow!',
        HttpStatus.TOO_MANY_REQUESTS,
      );

    await this.prisma.coloringBookPage.update({
      where: { id: page.id },
      data: { status: 'PENDING', error: null, ...(prompt ? { prompt } : {}) },
    });
    await this.audit.record({
      action: REDRAW_ACTION,
      actorId: book.childId,
      targetType: 'ColoringBook',
      targetId: book.id,
      metadata: { page: n },
    });
    this.kick();
    return this.get(me, id);
  }

  async saveColored(
    me: AccessTokenClaims,
    id: string,
    n: number,
    file: Express.Multer.File | undefined,
  ): Promise<BookView> {
    const book = await this.own(me, id);
    const page = book.pages.find((p) => p.n === n);
    if (!page) throw new NotFoundException('Page not found.');
    if (page.status !== 'READY') throw new ConflictException('This page is not drawn yet.');
    if (!file?.buffer?.length) throw new BadRequestException('The picture is missing.');
    if (file.size > BOOK_COLORED_MAX_BYTES)
      throw new BadRequestException('The picture is too large.');
    if (!pngSize(file.buffer))
      throw new BadRequestException('The picture must be a PNG made by the canvas.');
    const key = `books/${book.id}/${n}-c-${randomUUID()}.png`;
    await this.storage.put(key, file.buffer, 'image/png');
    await this.prisma.coloringBookPage.update({
      where: { id: page.id },
      data: { coloredKey: key },
    });
    await this.removeKeys([page.coloredKey]);
    return this.get(me, id);
  }

  async pageImage(
    me: AccessTokenClaims,
    id: string,
    n: number,
    colored: boolean,
  ): Promise<StoredImage> {
    const book = await this.own(me, id);
    const page = book.pages.find((p) => p.n === n);
    const key = colored ? (page?.coloredKey ?? page?.imageKey) : page?.imageKey;
    if (!page || !key) throw new NotFoundException('Picture not found.');
    const obj = await this.storage.get(key);
    return {
      body: obj.body,
      contentLength: obj.contentLength,
      contentType: 'image/png',
      fileName: `${book.title}-${n}.png`,
    };
  }

  /** The book's pictures in order, for the PDF (the coloured version where there is one). */
  async pdfContent(me: AccessTokenClaims, id: string, colored: boolean) {
    const book = await this.own(me, id);
    const pages: Buffer[] = [];
    for (const p of [...book.pages].sort((a, b) => a.n - b.n)) {
      const key = colored ? (p.coloredKey ?? p.imageKey) : p.imageKey;
      if (p.status === 'READY' && key) pages.push(await this.read(key));
    }
    if (!pages.length) throw new ConflictException('The book has no pages yet.');
    return { title: book.title, pages };
  }

  async remove(me: AccessTokenClaims, id: string): Promise<void> {
    const book = await this.own(me, id);
    await this.prisma.coloringBook.delete({ where: { id } });
    await this.removeKeys(book.pages.flatMap((p) => [p.imageKey, p.coloredKey]));
  }

  // ---------- the parent: the child's photo ----------

  async faceStatus(parentId: string, childId: string): Promise<FacePhotoStatus> {
    await this.center.assertParent(parentId, childId);
    const face = await this.prisma.facePhoto.findUnique({ where: { childId } });
    return { hasFace: !!face, updatedAt: face?.updatedAt.toISOString() ?? null };
  }

  async setFace(
    parentId: string,
    childId: string,
    file: Express.Multer.File | undefined,
    ctx: RequestContext,
  ): Promise<FacePhotoStatus> {
    await this.center.assertParent(parentId, childId);
    if (!file?.buffer?.length) throw new BadRequestException('The photo is missing.');
    if (file.size > FACE_PHOTO_MAX_BYTES)
      throw new BadRequestException('The photo is too large (5 MB at most).');
    const type = photoType(file.buffer);
    if (!type) throw new BadRequestException('The photo must be a JPEG, PNG or WebP picture.');
    const old = await this.prisma.facePhoto.findUnique({ where: { childId } });
    const key = `faces/${childId}/${randomUUID()}.${type.ext}`;
    await this.storage.put(key, file.buffer, type.mime);
    const face = await this.prisma.facePhoto.upsert({
      where: { childId },
      create: { childId, parentId, fileKey: key, mimeType: type.mime },
      update: { parentId, fileKey: key, mimeType: type.mime },
    });
    if (old) await this.removeKeys([old.fileKey]);
    await this.audit.record(
      { action: 'face.set', actorId: parentId, targetType: 'Child', targetId: childId },
      ctx,
    );
    return { hasFace: true, updatedAt: face.updatedAt.toISOString() };
  }

  async removeFace(parentId: string, childId: string, ctx: RequestContext): Promise<void> {
    await this.center.assertParent(parentId, childId);
    const face = await this.prisma.facePhoto.findUnique({ where: { childId } });
    if (!face) return;
    await this.prisma.facePhoto.delete({ where: { childId } });
    await this.removeKeys([face.fileKey]);
    await this.audit.record(
      { action: 'face.remove', actorId: parentId, targetType: 'Child', targetId: childId },
      ctx,
    );
  }

  async faceImage(parentId: string, childId: string): Promise<StoredImage> {
    await this.center.assertParent(parentId, childId);
    const face = await this.prisma.facePhoto.findUnique({ where: { childId } });
    if (!face) throw new NotFoundException('No photo.');
    const obj = await this.storage.get(face.fileKey);
    return {
      body: obj.body,
      contentLength: obj.contentLength,
      contentType: face.mimeType,
      fileName: 'photo',
    };
  }
}
