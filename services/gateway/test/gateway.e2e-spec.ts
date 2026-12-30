import 'reflect-metadata';
import { matchRoute } from '../src/routes';
import { randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { config as loadEnv } from 'dotenv';
import { join } from 'node:path';
import express from 'express';
import type { INestApplication } from '@nestjs/common';
import { JWT_AUDIENCE, JWT_ISSUER } from '@masaqy/contracts';
import { exportJWK, generateKeyPair, SignJWT, type KeyLike } from 'jose';
import request from 'supertest';
import type Redis from 'ioredis';
import { createGateway } from '../src/app';
import { gatewayEnvSchema, type GatewayConfig } from '../src/config';

loadEnv({ path: join(__dirname, '..', '.env') });

// ---------- a fake "identity" upstream that records what it receives ----------
let upstream: Server;
let upstreamUrl: string;
let privateKey: KeyLike;
let lastSeen:
  { method: string; url: string; headers: Record<string, unknown>; body: string } | undefined;

async function startUpstream() {
  const kp = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
  privateKey = kp.privateKey;
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: 'test-key', alg: 'EdDSA', use: 'sig' };

  const app = express();
  app.get('/.well-known/jwks.json', (_req, res) => res.json({ keys: [jwk] }));
  app.get('/health/live', (_req, res) => res.json({ status: 'ok' }));
  app.get('/docs-json', (_req, res) =>
    res.json({
      openapi: '3.0.0',
      paths: { '/auth/login': {}, '/me': {}, '/health/live': {}, '/.well-known/jwks.json': {} },
      components: { schemas: { LoginDto: { type: 'object' } } },
    }),
  );
  app.get('/auth/slow', (_req, res) => {
    setTimeout(() => res.json({ late: true }), 3000).unref();
  });
  app.use((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      lastSeen = { method: req.method, url: req.url, headers: req.headers, body };
      res.setHeader('set-cookie', 'leak=1');
      res.status(200).json({ ok: true, path: req.url });
    });
  });
  await new Promise<void>((r) => {
    upstream = app.listen(0, '127.0.0.1', () => r());
  });
  upstreamUrl = `http://127.0.0.1:${(upstream.address() as AddressInfo).port}`;
}

const token = (claims: Record<string, unknown> = {}, opts: { iss?: string; exp?: string } = {}) =>
  new SignJWT({ roles: ['PARENT'], perms: [], sid: randomUUID(), scope: 'user', ...claims })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test-key', typ: 'at+jwt' })
    .setSubject(randomUUID())
    .setIssuer(opts.iss ?? JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(opts.exp ?? '5m')
    .sign(privateKey);

function configFor(overrides: Partial<Record<string, string>> = {}): GatewayConfig {
  return gatewayEnvSchema.parse({
    PORT: '0',
    REDIS_URL: process.env.REDIS_URL,
    IDENTITY_URL: upstreamUrl,
    LMS_URL: upstreamUrl,
    BILLING_URL: upstreamUrl,
    NOTIFICATIONS_URL: upstreamUrl,
    ACTIVITIES_URL: upstreamUrl,
    UPSTREAM_TIMEOUT_MS: '1000',
    MAX_BODY_BYTES: '1024',
    DOCS_ENABLED: 'true',
    LOG_LEVEL: 'error',
    ...overrides,
  });
}

const gateways: { app: INestApplication; redis: Redis }[] = [];
async function boot(overrides: Partial<Record<string, string>> = {}) {
  // a fresh Redis key prefix per gateway, so rate-limit counters never leak between tests
  const g = await createGateway(configFor(overrides), {
    logger: false,
    redisKeyPrefix: `test:${randomUUID()}`,
  });
  await g.app.init();
  gateways.push(g);
  return g.app;
}

let app: INestApplication;
const http = () => request(app.getHttpServer());

beforeAll(async () => {
  if (!process.env.REDIS_URL) throw new Error('services/gateway/.env needs REDIS_URL');
  await startUpstream();
  app = await boot();
});

afterAll(async () => {
  for (const g of gateways) {
    await g.app.close();
    g.redis.disconnect();
  }
  await new Promise((r) => upstream.close(r));
});

describe('routing', () => {
  it('forwards method, path, query and body to the right service', async () => {
    const res = await http()
      .post('/api/v1/auth/login?lang=ar')
      .send({ email: 'a@b.co' })
      .expect(200);
    expect(res.body).toEqual({ ok: true, path: '/auth/login?lang=ar' });
    expect(lastSeen).toMatchObject({ method: 'POST', url: '/auth/login?lang=ar' });
    expect(JSON.parse(lastSeen!.body)).toEqual({ email: 'a@b.co' });
  });

  it('answers 404 for anything not in the route table, including service internals', async () => {
    for (const path of [
      '/api/v1/health/live',
      '/api/v1/.well-known/jwks.json',
      '/api/v1/docs-json',
      '/api/v1/nope',
      '/api/v1/meta',
      // service-to-service endpoints (identity /internal/*) are never exposed
      '/api/v1/internal/children/lookup',
    ]) {
      const res = await http().get(path).expect(404);
      expect(res.headers['content-type']).toContain('application/problem+json');
    }
  });

  it('rejects path tricks', async () => {
    for (const path of [
      '/api/v1/me/../health/live',
      '/api/v1/me/%2e%2e/health',
      '/api/v1/me//x',
      '/api/v1/me/%2Fx',
    ]) {
      await http()
        .get(path)
        .set('authorization', `Bearer ${await token()}`)
        .expect(400);
    }
  });

  it('serves its own health endpoints', async () => {
    await http().get('/health/live').expect(200, { status: 'ok' });
    const ready = await http().get('/health/ready').expect(200);
    expect(ready.body.checks).toEqual({
      redis: 'up',
      identity: 'up',
      lms: 'up',
      billing: 'up',
      notifications: 'up',
      activities: 'up',
    });
  });
});

describe('headers', () => {
  it('strips cookies and hop-by-hop headers, forwards the client IP and a request id', async () => {
    await http()
      .get('/api/v1/auth/whoami')
      .set('cookie', 'mk_at=secret')
      .set('x-forwarded-for', '203.0.113.7') // set by the trusted Next.js server (loopback)
      .set('x-request-id', 'trace-from-web-123')
      .expect(200)
      .expect((r) => expect(r.headers['set-cookie']).toBeUndefined());

    expect(lastSeen!.headers.cookie).toBeUndefined();
    expect(lastSeen!.headers['x-forwarded-for']).toBe('203.0.113.7');
    expect(lastSeen!.headers['x-request-id']).toBe('trace-from-web-123');
  });

  it('ignores X-Forwarded-For from callers that are not trusted proxies', async () => {
    const strict = await boot({ TRUSTED_PROXIES: '10.255.255.1' });
    await request(strict.getHttpServer())
      .get('/api/v1/auth/whoami')
      .set('x-forwarded-for', '203.0.113.7')
      .expect(200);
    expect(lastSeen!.headers['x-forwarded-for']).toMatch(/127\.0\.0\.1$/);
  });

  it('adds security headers', async () => {
    const res = await http().get('/api/v1/auth/whoami');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });
});

describe('access tokens', () => {
  it('blocks protected routes without a valid token', async () => {
    const none = await http().get('/api/v1/me').expect(401);
    expect(none.body.code).toBe('INVALID_TOKEN');
    await http().get('/api/v1/me').set('authorization', 'Bearer garbage').expect(401);
    await http()
      .get('/api/v1/me')
      .set('authorization', `Bearer ${await token({}, { iss: 'someone-else' })}`)
      .expect(401);
    await http()
      .get('/api/v1/me')
      .set('authorization', `Bearer ${await token({}, { exp: '-1m' })}`)
      .expect(401);
  });

  it('lets a valid token through and forwards it to the service', async () => {
    const t = await token();
    await http().get('/api/v1/me').set('authorization', `Bearer ${t}`).expect(200);
    expect(lastSeen!.headers.authorization).toBe(`Bearer ${t}`);
  });

  it('keeps child tokens out of adult routes and adult tokens out of child routes', async () => {
    const child = await token({ scope: 'child', roles: ['CHILD'], pid: randomUUID() });
    const adult = await token();
    for (const path of ['/api/v1/me', '/api/v1/children', '/api/v1/admin/users']) {
      const res = await http().get(path).set('authorization', `Bearer ${child}`).expect(403);
      expect(res.body.code).toBe('WRONG_SCOPE');
    }
    await http().get('/api/v1/child/me').set('authorization', `Bearer ${child}`).expect(200);
    // the learning API is for children only
    await http().get('/api/v1/learn/courses').set('authorization', `Bearer ${child}`).expect(200);
    const learn = await http()
      .get('/api/v1/learn/courses')
      .set('authorization', `Bearer ${adult}`)
      .expect(403);
    expect(learn.body.code).toBe('WRONG_SCOPE');
    const res = await http()
      .get('/api/v1/child/me')
      .set('authorization', `Bearer ${adult}`)
      .expect(403);
    expect(res.body.code).toBe('WRONG_SCOPE');
  });

  it('allows large bodies only on the lesson-file upload route', () => {
    expect(matchRoute('/admin/catalog/lesson-files')?.maxBodyBytes).toBe(210_000_000);
    expect(matchRoute('/admin/catalog/courses')?.maxBodyBytes).toBeUndefined();
    expect(matchRoute('/learn/courses')).toMatchObject({ service: 'lms', scope: 'child' });
    expect(matchRoute('/learn/submission-files')).toMatchObject({
      scope: 'child',
      maxBodyBytes: 11_000_000,
    });
    expect(matchRoute('/learn/assignments')?.maxBodyBytes).toBeUndefined();
  });

  it('does not require a token on public routes', async () => {
    await http().post('/api/v1/auth/register').send({}).expect(200);
  });
});

describe('rate limits', () => {
  it('blocks the 11th login attempt per minute from one IP, not other IPs', async () => {
    const limited = await boot();
    const hit = (ip: string) =>
      request(limited.getHttpServer())
        .post('/api/v1/auth/login')
        .set('x-forwarded-for', ip)
        .send({});
    for (let i = 0; i < 10; i++) expect((await hit('198.51.100.1')).status).toBe(200);

    const blocked = await hit('198.51.100.1');
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('RATE_LIMITED');
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

    expect((await hit('198.51.100.2')).status).toBe(200);
  });

  it('exposes RateLimit headers', async () => {
    const res = await http().post('/api/v1/auth/register').send({});
    expect(res.headers['ratelimit-limit']).toBe('5');
    expect(Number(res.headers['ratelimit-remaining'])).toBeLessThan(5);
  });
});

describe('failures', () => {
  it('allows a bigger body only on the image upload route', async () => {
    const t = await token();
    const big = { big: 'x'.repeat(5000) };
    await http()
      .post('/api/v1/admin/cms/pages/home')
      .set('authorization', `Bearer ${t}`)
      .send(big)
      .expect(413);
    await http()
      .post('/api/v1/admin/cms/media')
      .set('authorization', `Bearer ${t}`)
      .send(big)
      .expect(200);
  });

  it('routes content, media and forms to the catalog service, publicly', async () => {
    await http().get('/api/v1/cms/pages/home').expect(200);
    expect(lastSeen!.url).toBe('/cms/pages/home');
    await http().post('/api/v1/forms/contact').send({}).expect(200);
    await http().get('/api/v1/admin/forms/messages').expect(401);
  });

  it('413 for bodies above the limit', async () => {
    await http()
      .post('/api/v1/auth/login')
      .send({ big: 'x'.repeat(5000) })
      .expect(413);
  });

  it('504 when the service is too slow', async () => {
    const res = await http().get('/api/v1/auth/slow').expect(504);
    expect(res.body.title).toBe('Gateway Timeout');
  });

  it('502 when the service is down', async () => {
    const down = await boot({ IDENTITY_URL: 'http://127.0.0.1:1' });
    const res = await request(down.getHttpServer()).post('/api/v1/auth/login').send({}).expect(502);
    expect(res.body.detail).not.toContain('127.0.0.1');
  });
});

describe('API docs', () => {
  it('merges only the publicly routed paths under /api/v1', async () => {
    const res = await http().get('/docs/openapi.json').expect(200);
    expect(Object.keys(res.body.paths).sort()).toEqual(['/api/v1/auth/login', '/api/v1/me']);
    expect(res.body.components.schemas.LoginDto).toBeDefined();
    await http().get('/docs').expect(200).expect('content-type', /html/);
  });
});
