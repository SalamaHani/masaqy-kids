import type { INestApplication } from '@nestjs/common';
import { PrismaClient } from '../generated/prisma';
import request from 'supertest';
import {
  bootApp,
  createUser,
  login,
  tokenFromMail,
  tokensFor,
  uniqueEmail,
  waitForMail,
} from './helpers';

const prisma = new PrismaClient();
let app: INestApplication;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

beforeAll(async () => {
  app = await bootApp();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('/me', () => {
  it('requires a token', async () => {
    const res = await http().get('/me').expect(401);
    expect(res.body.code).toBe('INVALID_TOKEN');
  });

  it('reads and updates the own profile, but not email or roles', async () => {
    const user = await createUser(prisma, 'PARENT');
    const { accessToken } = await tokensFor(app, user.email);

    const me = await http().get('/me').set(bearer(accessToken)).expect(200);
    expect(me.body).toMatchObject({ id: user.id, email: user.email, roles: ['PARENT'] });
    expect(me.body.passwordHash).toBeUndefined();
    expect(me.body.failedLoginAttempts).toBeUndefined();

    await http()
      .patch('/me')
      .set(bearer(accessToken))
      .send({ name: 'New Name', locale: 'en' })
      .expect(200)
      .expect((r) => expect(r.body).toMatchObject({ name: 'New Name', locale: 'en' }));

    await http().patch('/me').set(bearer(accessToken)).send({ email: 'x@y.z' }).expect(400);
    await http()
      .patch('/me')
      .set(bearer(accessToken))
      .send({ roles: ['ADMIN'] })
      .expect(400);
  });

  it('lists own sessions and can end one, but never another user’s', async () => {
    const alice = await createUser(prisma, 'PARENT');
    const bob = await createUser(prisma, 'PARENT');
    const a1 = await tokensFor(app, alice.email);
    const a2 = await tokensFor(app, alice.email);
    const b1 = await tokensFor(app, bob.email);

    const list = (await http().get('/me/sessions').set(bearer(a1.accessToken)).expect(200)).body;
    expect(list).toHaveLength(2);
    expect(list.filter((s: { current: boolean }) => s.current)).toHaveLength(1);

    // IDOR attempt: Alice tries to end Bob's session
    const bobSession = b1.refreshToken.split('.')[0];
    await http().delete(`/me/sessions/${bobSession}`).set(bearer(a1.accessToken)).expect(404);
    await http().post('/auth/refresh').send({ refreshToken: b1.refreshToken }).expect(200);

    // Alice ends her second device
    const a2Session = a2.refreshToken.split('.')[0];
    await http().delete(`/me/sessions/${a2Session}`).set(bearer(a1.accessToken)).expect(204);
    await http().post('/auth/refresh').send({ refreshToken: a2.refreshToken }).expect(401);
  });

  it('change-password keeps this device and signs out the others', async () => {
    const user = await createUser(prisma, 'PARENT');
    const here = await tokensFor(app, user.email);
    const other = await tokensFor(app, user.email);

    await http()
      .post('/me/change-password')
      .set(bearer(here.accessToken))
      .send({ currentPassword: 'Wrong-pass-2026', newPassword: 'Another-pass-2026' })
      .expect(400);

    await http()
      .post('/me/change-password')
      .set(bearer(here.accessToken))
      .send({ currentPassword: user.password, newPassword: 'Another-pass-2026' })
      .expect(200);

    await http().post('/auth/refresh').send({ refreshToken: other.refreshToken }).expect(401);
    await http().post('/auth/refresh').send({ refreshToken: here.refreshToken }).expect(200);
  });
});

describe('admin', () => {
  it('parents and trainers cannot use admin endpoints', async () => {
    for (const role of ['PARENT', 'TRAINER'] as const) {
      const u = await createUser(prisma, role);
      const { accessToken } = await tokensFor(app, u.email);
      await http().get('/admin/users').set(bearer(accessToken)).expect(403);
      await http().get('/admin/audit-logs').set(bearer(accessToken)).expect(403);
    }
  });

  it('invites a trainer who activates the account from the email and gets trainer rights only', async () => {
    const admin = await createUser(prisma, 'ADMIN');
    const { accessToken } = await tokensFor(app, admin.email);
    const email = uniqueEmail('trainer');

    const invited = await http()
      .post('/admin/users')
      .set(bearer(accessToken))
      .send({ name: 'Coach Omar', email, role: 'TRAINER' })
      .expect(201);
    expect(invited.body).toMatchObject({ email, roles: ['TRAINER'], emailVerified: false });

    // cannot sign in before accepting the invite
    expect((await login(app, email, 'Anything-2026')).status).toBe(401);

    const mail = await waitForMail(email, 'دعوة للانضمام');
    expect(mail).toContain('مدرب');
    const token = tokenFromMail(mail);
    await http()
      .post('/auth/reset-password')
      .send({ token, password: 'Coach-omar-2026' })
      .expect(200);

    const res = await login(app, email, 'Coach-omar-2026');
    expect(res.status).toBe(200);
    const claims = JSON.parse(
      Buffer.from(res.body.accessToken.split('.')[1], 'base64url').toString(),
    );
    expect(claims.roles).toEqual(['TRAINER']);
    expect(claims.perms).toEqual(['cohorts.teach']);
    expect(claims.perms).not.toContain('payments.read');

    // duplicate invite
    await http()
      .post('/admin/users')
      .set(bearer(accessToken))
      .send({ name: 'Coach Two', email, role: 'TRAINER' })
      .expect(409);
    // cannot invite a parent or child as staff
    await http()
      .post('/admin/users')
      .set(bearer(accessToken))
      .send({ name: 'Parent Pat', email: uniqueEmail('p'), role: 'PARENT' })
      .expect(400);
  });

  it('disabling a user ends all their sessions at once', async () => {
    const admin = await createUser(prisma, 'ADMIN');
    const trainer = await createUser(prisma, 'TRAINER');
    const adminT = await tokensFor(app, admin.email);
    const trainerT = await tokensFor(app, trainer.email);

    await http()
      .patch(`/admin/users/${trainer.id}/status`)
      .set(bearer(adminT.accessToken))
      .send({ status: 'DISABLED' })
      .expect(200);
    await http().post('/auth/refresh').send({ refreshToken: trainerT.refreshToken }).expect(401);
    expect((await login(app, trainer.email, trainer.password)).body.code).toBe('ACCOUNT_DISABLED');

    // an admin cannot disable themselves
    await http()
      .patch(`/admin/users/${admin.id}/status`)
      .set(bearer(adminT.accessToken))
      .send({ status: 'DISABLED' })
      .expect(400);
  });

  it('role changes are guarded: no CHILD role, no self-demotion', async () => {
    const admin = await createUser(prisma, 'ADMIN');
    const parent = await createUser(prisma, 'PARENT');
    const { accessToken } = await tokensFor(app, admin.email);

    await http()
      .put(`/admin/users/${parent.id}/roles`)
      .set(bearer(accessToken))
      .send({ roles: ['CHILD'] })
      .expect(400);
    await http()
      .put(`/admin/users/${admin.id}/roles`)
      .set(bearer(accessToken))
      .send({ roles: ['TRAINER'] })
      .expect(400);
    await http()
      .put(`/admin/users/${parent.id}/roles`)
      .set(bearer(accessToken))
      .send({ roles: ['PARENT', 'TRAINER'] })
      .expect(200)
      .expect((r) => expect(r.body.roles.sort()).toEqual(['PARENT', 'TRAINER']));
  });

  it('lists and searches users with cursor pagination', async () => {
    const admin = await createUser(prisma, 'ADMIN');
    const { accessToken } = await tokensFor(app, admin.email);
    const page1 = (await http().get('/admin/users?take=2').set(bearer(accessToken)).expect(200))
      .body;
    expect(page1.items).toHaveLength(2);
    expect(page1.nextCursor).toBeTruthy();
    const page2 = (
      await http()
        .get(`/admin/users?take=2&cursor=${page1.nextCursor}`)
        .set(bearer(accessToken))
        .expect(200)
    ).body;
    expect(page2.items[0].id).not.toBe(page1.items[1].id);

    const found = (
      await http()
        .get(`/admin/users?q=${encodeURIComponent(admin.email)}`)
        .set(bearer(accessToken))
        .expect(200)
    ).body;
    expect(found.items.map((u: { id: string }) => u.id)).toEqual([admin.id]);

    await http().get('/admin/users?take=1000').set(bearer(accessToken)).expect(400);
  });
});

describe('audit log', () => {
  it('records actions with ip and request id, readable by admins', async () => {
    const admin = await createUser(prisma, 'ADMIN');
    const { accessToken } = await tokensFor(app, admin.email);
    const res = await http()
      .get(`/admin/audit-logs?actorId=${admin.id}&action=auth.login`)
      .set(bearer(accessToken))
      .expect(200);
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ action: 'auth.login', actorId: admin.id });
    expect(res.body.items[0].requestId).toBeTruthy();
  });

  it('is append-only at the database level', async () => {
    const entry = await prisma.auditLog.findFirstOrThrow();
    await expect(
      prisma.auditLog.update({ where: { id: entry.id }, data: { action: 'tampered' } }),
    ).rejects.toThrow(/append-only/);
    await expect(prisma.auditLog.delete({ where: { id: entry.id } })).rejects.toThrow(
      /append-only/,
    );
    await expect(prisma.$executeRawUnsafe('TRUNCATE "AuditLog"')).rejects.toThrow(/append-only/);
  });

  it('never stores secrets', async () => {
    const rows = await prisma.auditLog.findMany({ take: 500, orderBy: { createdAt: 'desc' } });
    const dump = JSON.stringify(rows);
    expect(dump).not.toMatch(/password"\s*:/i);
    expect(dump).not.toMatch(/\$argon2/);
  });
});
