import { randomUUID } from 'node:crypto';
import type { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common';
import { MEDIA_MAX_BYTES } from '@masaqy/contracts';
import { AuditService, page, PrismaService, type RequestContext } from '../common';
import type { LmsConfig } from '../config';
import { sniffImage } from './image-sniff';

export const MEDIA_STORAGE = Symbol('MEDIA_STORAGE');

/** The S3 calls the media library needs (an interface so it stays swappable). */
export interface MediaStorage {
  put(key: string, body: Buffer, mime: string): Promise<void>;
  get(key: string): Promise<Readable>;
  remove(key: string): Promise<void>;
  ping(): Promise<void>;
}

export function s3Storage(config: LmsConfig): MediaStorage {
  const client = new S3Client({
    endpoint: config.S3_ENDPOINT,
    region: config.S3_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: config.S3_ACCESS_KEY, secretAccessKey: config.S3_SECRET_KEY },
  });
  const Bucket = config.S3_MEDIA_BUCKET;
  return {
    async put(Key, Body, ContentType) {
      await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType }));
    },
    async get(Key) {
      const res = await client.send(new GetObjectCommand({ Bucket, Key }));
      return res.Body as Readable;
    },
    async remove(Key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key }));
    },
    async ping() {
      await client.send(new HeadBucketCommand({ Bucket }));
    },
  };
}

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(MEDIA_STORAGE) private readonly storage: MediaStorage,
  ) {}

  async upload(
    file: { buffer: Buffer; size: number } | undefined,
    alt: { altAr: string; altEn: string },
    actorId: string,
    ctx: RequestContext,
  ) {
    if (!file) throw new BadRequestException('Choose an image file.');
    if (file.size > MEDIA_MAX_BYTES)
      throw new PayloadTooLargeException('Images can be up to 5 MB.');
    const image = sniffImage(file.buffer);
    if (!image) throw new BadRequestException('Only PNG, JPEG or WebP images are accepted.');

    const id = randomUUID();
    const objectKey = `cms/${id}.${image.ext}`;
    await this.storage.put(objectKey, file.buffer, image.mime);
    const asset = await this.prisma.mediaAsset.create({
      data: {
        id,
        objectKey,
        mime: image.mime,
        size: file.size,
        width: image.width,
        height: image.height,
        altAr: alt.altAr,
        altEn: alt.altEn,
        createdBy: actorId,
      },
    });
    await this.audit.record(
      {
        action: 'media.uploaded',
        actorId,
        targetType: 'media',
        targetId: id,
        metadata: { mime: image.mime, size: file.size },
      },
      ctx,
    );
    return this.view(asset);
  }

  async list(take: number, cursor?: string) {
    const rows = await this.prisma.mediaAsset.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    const result = page(rows, take);
    return { ...result, items: result.items.map((a) => this.view(a)) };
  }

  async updateAlt(
    id: string,
    alt: { altAr?: string; altEn?: string },
    actorId: string,
    ctx: RequestContext,
  ) {
    await this.findOr404(id);
    const asset = await this.prisma.mediaAsset.update({ where: { id }, data: alt });
    await this.audit.record(
      { action: 'media.updated', actorId, targetType: 'media', targetId: id },
      ctx,
    );
    return this.view(asset);
  }

  /** Images still used by a page section cannot be deleted. */
  async remove(id: string, actorId: string, ctx: RequestContext) {
    const asset = await this.findOr404(id);
    const [{ count }] = await this.prisma.$queryRaw<[{ count: bigint }]>`
      SELECT count(*)::bigint AS count FROM "Section" WHERE content::text LIKE ${'%' + id + '%'}`;
    if (count > 0n)
      throw new ConflictException('This image is used on a page. Remove it from the page first.');
    await this.prisma.mediaAsset.delete({ where: { id } });
    await this.storage.remove(asset.objectKey);
    await this.audit.record(
      { action: 'media.deleted', actorId, targetType: 'media', targetId: id },
      ctx,
    );
  }

  /** For the public site: the bytes and their type. */
  async open(id: string) {
    const asset = await this.findOr404(id);
    return { asset, stream: await this.storage.get(asset.objectKey) };
  }

  private async findOr404(id: string) {
    const asset = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) throw new NotFoundException('Image not found.');
    return asset;
  }

  private view(a: {
    id: string;
    mime: string;
    size: number;
    width: number | null;
    height: number | null;
    altAr: string;
    altEn: string;
    createdAt: Date;
  }) {
    return {
      id: a.id,
      url: `/api/v1/media/${a.id}`,
      mime: a.mime,
      size: a.size,
      width: a.width,
      height: a.height,
      alt: { ar: a.altAr, en: a.altEn },
      createdAt: a.createdAt,
    };
  }
}
