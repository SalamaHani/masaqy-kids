import type { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { ActivitiesConfig } from './config';

/** The private "artwork" bucket. Images are only ever served through this service. */
export interface ArtworkStorage {
  put(key: string, body: Buffer, contentType?: string): Promise<void>;
  get(key: string): Promise<{ body: Readable; contentLength?: number }>;
  remove(key: string): Promise<void>;
  ping(): Promise<void>;
}

export const ARTWORK_STORAGE = Symbol('ARTWORK_STORAGE');

export function s3ArtworkStorage(config: ActivitiesConfig): ArtworkStorage {
  const client = new S3Client({
    endpoint: config.S3_ENDPOINT,
    region: config.S3_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: config.S3_ACCESS_KEY, secretAccessKey: config.S3_SECRET_KEY },
  });
  const Bucket = config.S3_ARTWORK_BUCKET;
  return {
    async put(Key, Body, ContentType = 'image/png') {
      await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType }));
    },
    async get(Key) {
      const res = await client.send(new GetObjectCommand({ Bucket, Key }));
      return { body: res.Body as Readable, contentLength: res.ContentLength };
    },
    async remove(Key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key }));
    },
    async ping() {
      await client.send(new HeadBucketCommand({ Bucket }));
    },
  };
}

/**
 * A PNG made by the canvas: right signature, sane size. Returns its dimensions, or null.
 * Nothing else is accepted (the file is always served back as image/png with nosniff).
 */
export function pngSize(b: Buffer): { width: number; height: number } | null {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (b.length < 33 || !sig.every((v, i) => b[i] === v)) return null;
  if (b.toString('latin1', 12, 16) !== 'IHDR') return null;
  const width = b.readUInt32BE(16);
  const height = b.readUInt32BE(20);
  if (!width || !height || width > 3000 || height > 3000) return null;
  return { width, height };
}
