import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  ALL_PERMISSIONS,
  JWT_AUDIENCE,
  JWT_ISSUER,
  type ChildLookup,
  type Permission,
  type Role,
} from '@masaqy/contracts';
import { configureApp } from '@masaqy/nest-common';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type KeyLike } from 'jose';
import { createAppModule } from '../src/app.module';
import { loadActivitiesConfig } from '../src/config';
import type { Peers } from '../src/peers';
import type { ArtworkStorage } from '../src/storage';
import type { ImageAi } from '../src/books/image-ai';

/** Tests never call the real drawing service: by default AI drawing is switched off. */
export const NO_AI: ImageAi = {
  ready: false,
  draw: () => Promise.reject(new Error('no AI in tests')),
};

let privateKey: KeyLike;

/** a real 1×1 PNG */
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

export class MemoryStorage implements ArtworkStorage {
  files = new Map<string, Buffer>();
  async put(key: string, body: Buffer) {
    this.files.set(key, body);
  }
  async get(key: string) {
    const b = this.files.get(key);
    if (!b) throw new Error('missing');
    return { body: Readable.from(b), contentLength: b.length };
  }
  async remove(key: string) {
    this.files.delete(key);
  }
  async ping() {}
}

export class FakePeers implements Peers {
  children = new Map<string, ChildLookup>();
  members = new Set<string>();
  addChild(parentId: string, age = 8): string {
    const id = randomUUID();
    this.children.set(id, {
      id,
      parentId,
      displayName: 'ليان',
      birthYear: new Date().getFullYear() - age,
      certificateName: 'ليان',
      consents: {
        PUBLISH_NAME: false,
        PUBLISH_IMAGE: false,
        PUBLISH_VOICE: false,
        PUBLISH_WORK: false,
      },
    });
    return id;
  }
  async child(id: string) {
    return this.children.get(id) ?? null;
  }
  async isMember(id: string) {
    return this.members.has(id);
  }
}

export async function bootApp(
  storage: MemoryStorage,
  peers: FakePeers,
  imageAi: ImageAi = NO_AI,
): Promise<INestApplication> {
  const kp = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
  privateKey = kp.privateKey;
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: 'test', alg: 'EdDSA' };
  const moduleRef = await Test.createTestingModule({
    imports: [
      createAppModule(loadActivitiesConfig(), {
        tokenKeys: createLocalJWKSet({ keys: [jwk] }),
        storage,
        peers,
        imageAi,
      }),
    ],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  app.set('trust proxy', 1);
  configureApp(app);
  await app.init();
  return app;
}

export function tokenFor(
  who: {
    roles?: Role[];
    perms?: Permission[];
    scope?: 'user' | 'child';
    sub?: string;
    pid?: string;
  } = {},
): Promise<string> {
  return new SignJWT({
    roles: who.roles ?? ['PARENT'],
    perms: who.perms ?? [],
    sid: randomUUID(),
    scope: who.scope ?? 'user',
    ...(who.pid ? { pid: who.pid } : {}),
  })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test', typ: 'at+jwt' })
    .setSubject(who.sub ?? randomUUID())
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
}

export const childToken = (childId: string, parentId: string) =>
  tokenFor({ roles: ['CHILD'], scope: 'child', sub: childId, pid: parentId });
export const adminToken = () => tokenFor({ roles: ['ADMIN'], perms: ALL_PERMISSIONS });
