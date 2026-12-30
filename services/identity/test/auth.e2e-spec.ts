import type { INestApplication } from '@nestjs/common';
import { JWT_AUDIENCE, JWT_ISSUER } from '@masaqy/contracts';
import { PrismaClient } from '../generated/prisma';
import { createLocalJWKSet, jwtVerify } from 'jose';
import request from 'supertest';
import { MAX_FAILED_LOGINS } from '../src/auth/auth.service';
import {
  bootApp,
  createUser,
  GOOD_PASSWORD,
  login,
  mailCount,
  tokenFromMail,
  tokensFor,
  uniqueEmail,
  waitForMail,
} from './helpers';

const prisma = new PrismaClient();
let app: INestApplication;
const http = () => request(app.getHttpServer());

const signup = (email: string, overrides: Record<string, unknown> = {}) =>
  http()
    .post('/auth/register')
    .send({
      name: 'Sara Alqahtani',
      email,
      phone: '+966501234567',
      password: GOOD_PASSWORD,
      acceptTerms: true,
      acceptPrivacy: true,
      ...overrides,
    });

beforeAll(async () => {
  app = await bootApp();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('parent registration and email verification', () => {
  it('registers a parent, emails a link, blocks login until verified, then signs in', async () => {
    const email = uniqueEmail('parent');
    await signup(email).expect(202, { status: 'accepted' });

    const user = await prisma.user.findUniqueOrThrow({
      where: { email },
      include: { roles: { include: { role: true } } },
    });
    expect(user.roles.map((r) => r.role.key)).toEqual(['PARENT']);
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
    expect(user.termsAcceptedAt).not.toBeNull();
    expect(user.privacyAcceptedAt).not.toBeNull();

    const blocked = await login(app, email, GOOD_PASSWORD);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('EMAIL_NOT_VERIFIED');

    const mail = await waitForMail(email, 'فعّل حسابك');
    expect(mail).toContain('http://localhost:3100/ar/verify-email?token=');
    const token = tokenFromMail(mail);

    await http().post('/auth/verify-email').send({ token }).expect(200, { status: 'verified' });
    // single use
    const again = await http().post('/auth/verify-email').send({ token }).expect(400);
    expect(again.body.code).toBe('INVALID_TOKEN');

    const ok = await login(app, email, GOOD_PASSWORD);
    expect(ok.status).toBe(200);
    expect(ok.body.user).toMatchObject({ email, roles: ['PARENT'], emailVerified: true });
    expect(ok.body.user.passwordHash).toBeUndefined();
  });

  it('sends English emails when the parent chose English', async () => {
    const email = uniqueEmail('en');
    await signup(email, { locale: 'en' }).expect(202);
    const mail = await waitForMail(email, 'Activate your MASAQY Kids account');
    expect(mail).toContain('/en/verify-email?token=');
  });

  it('does not reveal that an email is taken: same 202, a different email to the owner, no new user', async () => {
    const owner = await createUser(prisma, 'PARENT');
    await signup(owner.email).expect(202, { status: 'accepted' });
    await waitForMail(owner.email, 'لديك حساب');
    expect(await prisma.user.count({ where: { email: owner.email } })).toBe(1);
  });

  it('treats emails case-insensitively', async () => {
    const email = uniqueEmail('case');
    await signup(email.toUpperCase()).expect(202);
    expect(await prisma.user.count({ where: { email } })).toBe(1);
  });

  it('rejects weak passwords, missing consent and unknown fields', async () => {
    const weak = await signup(uniqueEmail('weak'), { password: 'short' }).expect(400);
    expect(weak.body.code).toBe('WEAK_PASSWORD');

    const noTerms = await signup(uniqueEmail('terms'), { acceptTerms: false }).expect(400);
    expect(noTerms.body.errors).toEqual(expect.arrayContaining([expect.stringContaining('terms')]));

    const badPhone = await signup(uniqueEmail('phone'), { phone: '0501234567' }).expect(400);
    expect(badPhone.body.errors.join()).toContain('phone');

    // mass assignment: nobody can sign themselves up as an admin
    const sneaky = await signup(uniqueEmail('sneaky'), { roles: ['ADMIN'] }).expect(400);
    expect(sneaky.body.errors.join()).toContain('roles');
  });

  it('resend-verification answers 202 for unknown emails and sends nothing', async () => {
    const ghost = uniqueEmail('ghost');
    await http().post('/auth/resend-verification').send({ email: ghost }).expect(202);
    await new Promise((r) => setTimeout(r, 500));
    expect(await mailCount(ghost)).toBe(0);
  });
});

describe('login protection', () => {
  it('gives the same answer for an unknown email and a wrong password', async () => {
    const user = await createUser(prisma, 'PARENT');
    const unknown = await login(app, uniqueEmail('nobody'), GOOD_PASSWORD);
    const wrong = await login(app, user.email, 'Wrong-pass-2026');
    expect(unknown.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(unknown.body.code).toBe('INVALID_CREDENTIALS');
    expect(wrong.body.code).toBe(unknown.body.code);
    expect(wrong.body.detail).toBe(unknown.body.detail);
  });

  it(`locks the account after ${MAX_FAILED_LOGINS} wrong passwords, even for the right one`, async () => {
    const user = await createUser(prisma, 'PARENT');
    for (let i = 0; i < MAX_FAILED_LOGINS; i++) {
      expect((await login(app, user.email, `Wrong-pass-${i}x`)).status).toBe(401);
    }
    const locked = await login(app, user.email, GOOD_PASSWORD);
    expect(locked.status).toBe(403);
    expect(locked.body.code).toBe('ACCOUNT_LOCKED');

    const audit = await prisma.auditLog.findMany({
      where: { targetId: user.id, action: 'auth.locked' },
    });
    expect(audit).toHaveLength(1);
  });

  it('refuses disabled accounts', async () => {
    const user = await createUser(prisma, 'PARENT');
    await prisma.user.update({ where: { id: user.id }, data: { status: 'DISABLED' } });
    const res = await login(app, user.email, GOOD_PASSWORD);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('ACCOUNT_DISABLED');
  });
});

describe('access tokens', () => {
  it('are Ed25519 JWTs verifiable with the public JWKS only', async () => {
    const user = await createUser(prisma, 'TRAINER');
    const { accessToken } = await tokensFor(app, user.email);
    const jwks = (await http().get('/.well-known/jwks.json').expect(200)).body;
    expect(jwks.keys[0]).toMatchObject({ kty: 'OKP', crv: 'Ed25519', alg: 'EdDSA' });
    expect(jwks.keys[0].d).toBeUndefined(); // never the private part

    const { payload, protectedHeader } = await jwtVerify(accessToken, createLocalJWKSet(jwks), {
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    expect(protectedHeader.alg).toBe('EdDSA');
    expect(payload).toMatchObject({
      sub: user.id,
      roles: ['TRAINER'],
      perms: ['cohorts.teach'],
      scope: 'user',
    });
  });

  it('rejects a tampered token', async () => {
    const user = await createUser(prisma, 'PARENT');
    const { accessToken } = await tokensFor(app, user.email);
    const [h, p, s] = accessToken.split('.');
    const claims = JSON.parse(Buffer.from(p!, 'base64url').toString());
    claims.roles = ['ADMIN'];
    claims.perms = ['users.manage'];
    const forged = `${h}.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.${s}`;
    await http().get('/admin/users').set('authorization', `Bearer ${forged}`).expect(401);
  });
});

describe('refresh tokens', () => {
  it('rotate on every use; replaying an old one ends the session', async () => {
    const user = await createUser(prisma, 'PARENT');
    const first = await tokensFor(app, user.email);

    const second = (
      await http().post('/auth/refresh').send({ refreshToken: first.refreshToken }).expect(200)
    ).body;
    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(second.accessToken).toBeTruthy();

    // attacker replays the first token
    const replay = await http()
      .post('/auth/refresh')
      .send({ refreshToken: first.refreshToken })
      .expect(401);
    expect(replay.body.code).toBe('TOKEN_REUSED');

    // the legitimate newer token is dead too: the whole session was revoked
    await http().post('/auth/refresh').send({ refreshToken: second.refreshToken }).expect(401);

    const reuse = await prisma.auditLog.findFirst({
      where: { actorId: user.id, action: 'auth.refresh_reuse' },
    });
    expect(reuse).not.toBeNull();
  });

  it('logout ends the session', async () => {
    const user = await createUser(prisma, 'PARENT');
    const t = await tokensFor(app, user.email);
    await http().post('/auth/logout').send({ refreshToken: t.refreshToken }).expect(204);
    await http().post('/auth/refresh').send({ refreshToken: t.refreshToken }).expect(401);
  });

  it('rejects garbage without touching the database', async () => {
    await http().post('/auth/refresh').send({ refreshToken: 'not-a-token' }).expect(401);
  });
});

describe('password reset', () => {
  it('works once, keeps the link alive after a rejected password, and signs out every device', async () => {
    const user = await createUser(prisma, 'PARENT');
    const session = await tokensFor(app, user.email);

    await http().post('/auth/forgot-password').send({ email: user.email }).expect(202);
    const token = tokenFromMail(await waitForMail(user.email, 'إعادة تعيين كلمة المرور'));

    const weak = await http()
      .post('/auth/reset-password')
      .send({ token, password: 'abc' })
      .expect(400);
    expect(weak.body.code).toBe('WEAK_PASSWORD');

    const newPassword = 'Brand-new-pass-77';
    await http().post('/auth/reset-password').send({ token, password: newPassword }).expect(200);
    await http().post('/auth/reset-password').send({ token, password: newPassword }).expect(400);

    expect((await login(app, user.email, GOOD_PASSWORD)).status).toBe(401);
    expect((await login(app, user.email, newPassword)).status).toBe(200);
    // the session from before the reset is gone
    await http().post('/auth/refresh').send({ refreshToken: session.refreshToken }).expect(401);
  });

  it('answers 202 for unknown emails and sends nothing', async () => {
    const ghost = uniqueEmail('ghost');
    await http()
      .post('/auth/forgot-password')
      .send({ email: ghost })
      .expect(202, { status: 'accepted' });
    await new Promise((r) => setTimeout(r, 500));
    expect(await mailCount(ghost)).toBe(0);
  });
});
