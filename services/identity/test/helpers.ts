import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { configureApp } from '@masaqy/nest-common';
import type { Role } from '@masaqy/contracts';
import { PrismaClient } from '../generated/prisma';
import { Algorithm, hash } from '@node-rs/argon2';
import request, { type Response } from 'supertest';
import { createAppModule } from '../src/app.module';
import { loadIdentityConfig } from '../src/config';

export async function bootApp(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [createAppModule(loadIdentityConfig())],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  app.set('trust proxy', 1);
  configureApp(app);
  await app.init();
  return app;
}

export const uniqueEmail = (prefix: string) => `${prefix}-${randomUUID().slice(0, 8)}@test.local`;
export const GOOD_PASSWORD = 'Strong-pass-2026';

/** Creates a ready-to-use account directly in the database (verified, with a password). */
export async function createUser(prisma: PrismaClient, role: Role, password = GOOD_PASSWORD) {
  const email = uniqueEmail(role.toLowerCase());
  const user = await prisma.user.create({
    data: {
      email,
      name: `Test ${role}`,
      passwordHash: await hash(password, {
        algorithm: Algorithm.Argon2id,
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
      }),
      emailVerifiedAt: new Date(),
      roles: { create: { role: { connect: { key: role } } } },
    },
  });
  return { ...user, password };
}

export async function login(
  app: INestApplication,
  email: string,
  password: string,
): Promise<Response> {
  const res = await request(app.getHttpServer()).post('/auth/login').send({ email, password });
  return res;
}

export async function tokensFor(app: INestApplication, email: string, password = GOOD_PASSWORD) {
  const res = await login(app, email, password);
  if (res.status !== 200)
    throw new Error(`login failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as { accessToken: string; refreshToken: string };
}

// ---------- Mailpit (real SMTP capture) ----------

interface MailSummary {
  ID: string;
  Subject: string;
}

const MAILPIT = () => process.env.MAILPIT_API_URL ?? 'http://localhost:48025';

/** Waits until an email to `to` whose subject contains `subject` arrives, returns its text body. */
export async function waitForMail(
  to: string,
  subject: string,
  timeoutMs = 10_000,
): Promise<string> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(`${MAILPIT()}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const data = (await res.json()) as { messages: MailSummary[] };
    const hit = data.messages.find((m) => m.Subject.includes(subject));
    if (hit) {
      const msg = (await (await fetch(`${MAILPIT()}/api/v1/message/${hit.ID}`)).json()) as {
        Text: string;
      };
      return msg.Text;
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error(`no email to ${to} with subject containing "${subject}"`);
}

export async function mailCount(to: string): Promise<number> {
  const res = await fetch(`${MAILPIT()}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
  return ((await res.json()) as { messages: MailSummary[] }).messages.length;
}

export function tokenFromMail(text: string): string {
  const m = /[?&]token=([A-Za-z0-9_-]+)/.exec(text);
  if (!m) throw new Error('no token link in email');
  return m[1]!;
}
