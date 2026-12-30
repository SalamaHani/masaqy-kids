import type { Readable } from 'node:stream';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { LessonFileMime } from '@masaqy/contracts';
import type { LmsConfig } from '../config';

export const LESSON_STORAGE = Symbol('LESSON_STORAGE');
export const SUBMISSION_STORAGE = Symbol('SUBMISSION_STORAGE');

export interface StoredObject {
  body: Readable;
  /** 206 when a byte range was served */
  status: 200 | 206;
  contentLength?: number;
  contentRange?: string;
}

/** Private lesson files (lms-media bucket). Range reads let videos seek without downloading everything. */
export interface LessonStorage {
  put(key: string, body: Buffer, mime: string): Promise<void>;
  get(key: string, range?: string): Promise<StoredObject>;
  remove(key: string): Promise<void>;
  ping(): Promise<void>;
}

/** Only a single "bytes=a-b" range is passed on; anything else is served whole. */
export function safeRange(header: string | undefined): string | undefined {
  return header && /^bytes=\d{0,15}-\d{0,15}$/.test(header) && header !== 'bytes=-'
    ? header
    : undefined;
}

/** Private storage in one bucket: lesson files (lms-media) or children's submissions. */
export function s3LessonStorage(
  config: LmsConfig,
  bucket = config.S3_LESSON_BUCKET,
): LessonStorage {
  const client = new S3Client({
    endpoint: config.S3_ENDPOINT,
    region: config.S3_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: config.S3_ACCESS_KEY, secretAccessKey: config.S3_SECRET_KEY },
  });
  const Bucket = bucket;
  return {
    async put(Key, Body, ContentType) {
      await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType }));
    },
    async get(Key, range) {
      const res = await client.send(new GetObjectCommand({ Bucket, Key, Range: range }));
      return {
        body: res.Body as Readable,
        status: res.ContentRange ? 206 : 200,
        contentLength: res.ContentLength,
        contentRange: res.ContentRange,
      };
    },
    async remove(Key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key }));
    },
    async ping() {
      await client.send(new HeadBucketCommand({ Bucket }));
    },
  };
}

/** Detects the real type from the first bytes. The file name and browser-sent type are ignored. */
export function sniffLessonFile(b: Buffer): LessonFileMime | null {
  const starts = (...bytes: number[]) => bytes.every((v, i) => b[i] === v);
  if (b.length < 12) return null;
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf';
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP')
    return 'image/webp';
  if (b.toString('latin1', 4, 8) === 'ftyp') return 'video/mp4';
  if (starts(0x1a, 0x45, 0xdf, 0xa3)) return 'video/webm';
  if (b.toString('latin1', 0, 3) === 'ID3' || (b[0] === 0xff && (b[1]! & 0xe0) === 0xe0))
    return 'audio/mpeg';
  return null;
}
