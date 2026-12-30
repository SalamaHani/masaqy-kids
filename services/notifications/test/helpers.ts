import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  JWT_AUDIENCE,
  JWT_ISSUER,
  type EventEnvelope,
  type EventPayloads,
  type EventType,
  type Role,
  type UpcomingSession,
  type UserContact,
} from '@masaqy/contracts';
import { configureApp } from '@masaqy/nest-common';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type KeyLike } from 'jose';
import { createAppModule } from '../src/app.module';
import { loadNotificationsConfig } from '../src/config';
import type { Mailer } from '../src/mailer';
import type { Peers } from '../src/peers';
import type { RenderedMail } from '../src/templates';

let privateKey: KeyLike;

/** Collects emails instead of sending them; can be told to fail. */
export class FakeMailer implements Mailer {
  sent: { to: string; mail: RenderedMail }[] = [];
  down = false;
  async send(to: string, mail: RenderedMail) {
    if (this.down) throw new Error('smtp down');
    this.sent.push({ to, mail });
  }
}

export class FakePeers implements Peers {
  contacts = new Map<string, UserContact>();
  sessions: UpcomingSession[] = [];
  identityDown = false;

  addUser(locale: 'ar' | 'en' = 'ar', active = true): string {
    const id = randomUUID();
    this.contacts.set(id, {
      id,
      email: `${id.slice(0, 8)}@example.test`,
      name: 'سارة',
      locale,
      active,
    });
    return id;
  }
  async users(ids: string[]) {
    if (this.identityDown) throw new Error('identity down');
    return ids.map((id) => this.contacts.get(id)).filter((c): c is UserContact => Boolean(c));
  }
  async upcomingSessions(from: Date, to: Date) {
    return this.sessions.filter((s) => {
      const t = Date.parse(s.startsAt);
      return t >= from.getTime() && t < to.getTime();
    });
  }
}

export function event<T extends EventType>(type: T, payload: EventPayloads[T]): EventEnvelope<T> {
  return { id: randomUUID(), type, occurredAt: new Date().toISOString(), source: 'test', payload };
}

export async function bootApp(mailer: FakeMailer, peers: FakePeers): Promise<INestApplication> {
  const kp = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
  privateKey = kp.privateKey;
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: 'test', alg: 'EdDSA' };
  const moduleRef = await Test.createTestingModule({
    imports: [
      createAppModule(loadNotificationsConfig(), {
        tokenKeys: createLocalJWKSet({ keys: [jwk] }),
        mailer,
        peers,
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
  who: { roles?: Role[]; scope?: 'user' | 'child'; sub?: string } = {},
): Promise<string> {
  return new SignJWT({
    roles: who.roles ?? ['PARENT'],
    perms: [],
    sid: randomUUID(),
    scope: who.scope ?? 'user',
  })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test', typ: 'at+jwt' })
    .setSubject(who.sub ?? randomUUID())
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
}
