import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ARTWORK_IMAGE_MAX_BYTES,
  ARTWORK_KINDS,
  ARTWORK_STATE_MAX_BYTES,
  ARTWORKS_PER_CHILD,
  STUDIO_STICKERS,
  type AccessTokenClaims,
  type ArtworkDetail,
  type ArtworkView,
  type ColoringState,
  type StudioState,
} from '@masaqy/contracts';
import { z } from 'zod';
import type { Artwork } from '../generated/prisma';
import { CenterService, childOf, parse } from './center.service';
import { PrismaService } from './common';
import { PEERS, type Peers } from './peers';
import { ARTWORK_STORAGE, pngSize, type ArtworkStorage } from './storage';

const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const coord = z.number().finite().min(-2000).max(4000);
const stroke = z.object({
  c: colour,
  w: z.number().min(1).max(120),
  p: z.array(coord).min(2).max(4000),
});

const coloringState = z
  .object({
    v: z.literal(1),
    fills: z.record(z.string().regex(/^\d{1,3}$/), colour),
    strokes: z.array(stroke.strict()).max(1500),
  })
  .strict();

const studioState = z
  .object({
    v: z.literal(1),
    bg: colour,
    items: z
      .array(
        z.discriminatedUnion('k', [
          stroke.extend({ k: z.literal('stroke') }).strict(),
          z
            .object({
              k: z.literal('shape'),
              shape: z.enum(['rect', 'circle', 'triangle', 'star', 'heart']),
              x: coord,
              y: coord,
              s: z.number().min(5).max(800),
              c: colour,
            })
            .strict(),
          z
            .object({
              k: z.literal('sticker'),
              sticker: z.enum(STUDIO_STICKERS),
              x: coord,
              y: coord,
              s: z.number().min(5).max(800),
            })
            .strict(),
        ]),
      )
      .max(1500),
  })
  .strict();

const fieldsSchema = z
  .object({
    kind: z.enum(ARTWORK_KINDS),
    title: z.string().trim().min(1).max(80),
    templateId: z.string().uuid().optional(),
    state: z.string().max(ARTWORK_STATE_MAX_BYTES),
  })
  .strict();

const updateSchema = fieldsSchema.omit({ kind: true, templateId: true }).partial({ title: true });

function view(a: Artwork): ArtworkView {
  return {
    id: a.id,
    kind: a.kind,
    title: a.title,
    templateId: a.templateId,
    sizeBytes: a.sizeBytes,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

export interface ArtworkImage {
  body: NodeJS.ReadableStream;
  contentLength?: number;
  fileName: string;
}

@Injectable()
export class ArtworksService {
  private readonly logger = new Logger(ArtworksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly center: CenterService,
    @Inject(ARTWORK_STORAGE) private readonly storage: ArtworkStorage,
    @Inject(PEERS) private readonly peers: Peers,
  ) {}

  private image(file: Express.Multer.File | undefined): Buffer {
    if (!file?.buffer?.length) throw new BadRequestException('The picture is missing.');
    if (file.size > ARTWORK_IMAGE_MAX_BYTES)
      throw new BadRequestException('The picture is too large.');
    if (!pngSize(file.buffer))
      throw new BadRequestException('The picture must be a PNG made by the canvas.');
    return file.buffer;
  }

  private state(kind: Artwork['kind'], raw: string): ColoringState | StudioState {
    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      throw new BadRequestException('state: not JSON');
    }
    return kind === 'COLORING' ? parse(coloringState, json) : parse(studioState, json);
  }

  // ---------- the child ----------

  async list(me: AccessTokenClaims): Promise<ArtworkView[]> {
    const { childId } = childOf(me);
    const rows = await this.prisma.artwork.findMany({
      where: { childId },
      orderBy: { updatedAt: 'desc' },
      take: ARTWORKS_PER_CHILD,
    });
    return rows.map(view);
  }

  async get(me: AccessTokenClaims, id: string): Promise<ArtworkDetail> {
    const { childId } = childOf(me);
    const a = await this.prisma.artwork.findFirst({ where: { id, childId } });
    if (!a) throw new NotFoundException('Artwork not found.');
    return { ...view(a), state: a.state as unknown as ColoringState | StudioState };
  }

  async create(me: AccessTokenClaims, file: Express.Multer.File | undefined, body: unknown) {
    const { childId, parentId } = childOf(me);
    const fields = parse(fieldsSchema, body);
    const png = this.image(file);
    const state = this.state(fields.kind, fields.state);
    if (fields.kind === 'COLORING') {
      if (!fields.templateId) throw new BadRequestException('templateId: needed for a coloring');
      const t = await this.prisma.coloringTemplate.findFirst({
        where: { id: fields.templateId, published: true },
      });
      if (!t) throw new BadRequestException('templateId: unknown drawing');
      if (!t.isFree && !(await this.peers.isMember(childId).catch(() => false)))
        throw new ForbiddenException({
          message: 'This drawing is for members.',
          code: 'MEMBERS_ONLY',
        });
    } else if (fields.templateId) {
      throw new BadRequestException('templateId: only for a coloring');
    }
    if ((await this.prisma.artwork.count({ where: { childId } })) >= ARTWORKS_PER_CHILD)
      throw new ConflictException({
        message: `You can keep up to ${ARTWORKS_PER_CHILD} works. Delete one to save a new one.`,
        code: 'ARTWORK_LIMIT',
      });
    const id = randomUUID();
    const fileKey = `${childId}/${id}-${Date.now()}.png`;
    await this.storage.put(fileKey, png);
    try {
      const a = await this.prisma.artwork.create({
        data: {
          id,
          childId,
          parentId,
          kind: fields.kind,
          templateId: fields.templateId ?? null,
          title: fields.title,
          fileKey,
          sizeBytes: png.length,
          state: state as object,
        },
      });
      return view(a);
    } catch (err) {
      await this.storage.remove(fileKey).catch(() => undefined);
      throw err;
    }
  }

  /** Saving again: a new picture and state replace the old ones. */
  async update(
    me: AccessTokenClaims,
    id: string,
    file: Express.Multer.File | undefined,
    body: unknown,
  ) {
    const { childId } = childOf(me);
    const a = await this.prisma.artwork.findFirst({ where: { id, childId } });
    if (!a) throw new NotFoundException('Artwork not found.');
    const fields = parse(updateSchema, body);
    const png = this.image(file);
    const state = this.state(a.kind, fields.state);
    const fileKey = `${childId}/${id}-${Date.now()}.png`;
    await this.storage.put(fileKey, png);
    const updated = await this.prisma.artwork.update({
      where: { id },
      data: {
        fileKey,
        sizeBytes: png.length,
        state: state as object,
        title: fields.title ?? a.title,
      },
    });
    await this.storage
      .remove(a.fileKey)
      .catch((err: unknown) => this.logger.warn({ err, id }, 'old artwork image not removed'));
    return view(updated);
  }

  async remove(me: AccessTokenClaims, id: string) {
    const { childId } = childOf(me);
    const a = await this.prisma.artwork.findFirst({ where: { id, childId } });
    if (!a) throw new NotFoundException('Artwork not found.');
    await this.prisma.artwork.delete({ where: { id } });
    await this.storage
      .remove(a.fileKey)
      .catch((err: unknown) => this.logger.warn({ err, id }, 'artwork image not removed'));
  }

  async childImage(me: AccessTokenClaims, id: string): Promise<ArtworkImage> {
    const { childId } = childOf(me);
    const a = await this.prisma.artwork.findFirst({ where: { id, childId } });
    if (!a) throw new NotFoundException('Artwork not found.');
    return this.read(a);
  }

  // ---------- the parent ----------

  async forParent(parentId: string, childId: string): Promise<ArtworkView[]> {
    await this.center.assertParent(parentId, childId);
    const rows = await this.prisma.artwork.findMany({
      where: { childId, parentId },
      orderBy: { updatedAt: 'desc' },
      take: ARTWORKS_PER_CHILD,
    });
    return rows.map(view);
  }

  async parentImage(parentId: string, id: string): Promise<ArtworkImage> {
    const a = await this.prisma.artwork.findFirst({ where: { id, parentId } });
    if (!a) throw new NotFoundException('Artwork not found.');
    // the parent link is copied from the child's token; check it is still true
    await this.center.assertParent(parentId, a.childId);
    return this.read(a);
  }

  private async read(a: Artwork): Promise<ArtworkImage> {
    const obj = await this.storage.get(a.fileKey);
    const safe =
      a.title
        .replace(/[^\p{L}\p{N} _-]/gu, '')
        .trim()
        .slice(0, 60) || 'artwork';
    return { body: obj.body, contentLength: obj.contentLength, fileName: `${safe}.png` };
  }
}
