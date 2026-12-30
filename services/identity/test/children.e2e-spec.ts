import type { INestApplication } from '@nestjs/common';
import { MAX_CHILDREN_PER_PARENT } from '@masaqy/contracts';
import { PrismaClient } from '../generated/prisma';
import request from 'supertest';
import { MAX_FAILED_PINS } from '../src/children/children.service';
import { bootApp, createUser, tokensFor } from './helpers';

const prisma = new PrismaClient();
let app: INestApplication;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const year = new Date().getFullYear();
const claimsOf = (jwt: string) =>
  JSON.parse(Buffer.from(jwt.split('.')[1]!, 'base64url').toString());

const newChild = (overrides: Record<string, unknown> = {}) => ({
  displayName: 'سارة',
  birthYear: year - 8,
  schoolGrade: 'G3',
  interests: ['ROBOTICS', 'CODING'],
  avatar: 'rocket',
  ...overrides,
});

async function parentWithToken() {
  const parent = await createUser(prisma, 'PARENT');
  const { accessToken, refreshToken } = await tokensFor(app, parent.email);
  return { parent, token: accessToken, refreshToken };
}

beforeAll(async () => {
  app = await bootApp();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('child profiles', () => {
  it('a parent adds, reads, edits and lists children; only minimal data is stored', async () => {
    const { token } = await parentWithToken();
    const created = await http().post('/children').set(bearer(token)).send(newChild()).expect(201);
    expect(created.body).toMatchObject({
      displayName: 'سارة',
      ageGroup: '7-9',
      interests: ['ROBOTICS', 'CODING'],
      hasPin: false,
    });
    expect(created.body.username).toMatch(/^[a-z]+-[a-z]+-\d{2,4}$/);
    expect(created.body.pinHash).toBeUndefined();

    await http()
      .patch(`/children/${created.body.id}`)
      .set(bearer(token))
      .send({ displayName: 'Sara', avatar: 'panda', schoolGrade: null })
      .expect(200)
      .expect((r) =>
        expect(r.body).toMatchObject({ displayName: 'Sara', avatar: 'panda', schoolGrade: null }),
      );

    const list = await http().get('/children').set(bearer(token)).expect(200);
    expect(list.body).toHaveLength(1);
  });

  it('rejects ages outside 4–16, unknown values, digits in names and extra fields', async () => {
    const { token } = await parentWithToken();
    await http()
      .post('/children')
      .set(bearer(token))
      .send(newChild({ birthYear: year - 2 }))
      .expect(400);
    await http()
      .post('/children')
      .set(bearer(token))
      .send(newChild({ birthYear: year - 18 }))
      .expect(400);
    await http()
      .post('/children')
      .set(bearer(token))
      .send(newChild({ avatar: 'selfie' }))
      .expect(400);
    await http()
      .post('/children')
      .set(bearer(token))
      .send(newChild({ interests: ['HACKING'] }))
      .expect(400);
    await http()
      .post('/children')
      .set(bearer(token))
      .send(newChild({ displayName: 'Sara 0501234567' }))
      .expect(400);
    await http()
      .post('/children')
      .set(bearer(token))
      .send(newChild({ displayName: '<b>x</b>' }))
      .expect(400);
    // personal data the platform must not collect
    await http()
      .post('/children')
      .set(bearer(token))
      .send(newChild({ photoUrl: 'x', nationalId: '1' }))
      .expect(400);
  });

  it(`caps a family at ${MAX_CHILDREN_PER_PARENT} children`, async () => {
    const { parent, token } = await parentWithToken();
    await prisma.childProfile.createMany({
      data: Array.from({ length: MAX_CHILDREN_PER_PARENT }, (_, i) => ({
        parentId: parent.id,
        displayName: 'Kid',
        birthYear: year - 8,
        interests: [],
        avatar: 'star',
        username: `gold-owl-${1000 + i + Math.floor(Math.random() * 8000)}`,
      })),
    });
    await http().post('/children').set(bearer(token)).send(newChild()).expect(400);
  });

  it('another parent cannot see, change, delete or enter someone else’s child (404)', async () => {
    const a = await parentWithToken();
    const b = await parentWithToken();
    const child = (await http().post('/children').set(bearer(a.token)).send(newChild()).expect(201))
      .body;

    await http().get(`/children/${child.id}`).set(bearer(b.token)).expect(404);
    await http()
      .patch(`/children/${child.id}`)
      .set(bearer(b.token))
      .send({ avatar: 'cat' })
      .expect(404);
    await http()
      .put(`/children/${child.id}/consents`)
      .set(bearer(b.token))
      .send({ PUBLISH_NAME: true })
      .expect(404);
    await http()
      .put(`/children/${child.id}/pin`)
      .set(bearer(b.token))
      .send({ pin: ['cat', 'cat', 'cat', 'cat'] })
      .expect(404);
    await http().post(`/children/${child.id}/session`).set(bearer(b.token)).expect(404);
    await http().delete(`/children/${child.id}`).set(bearer(b.token)).expect(404);
    expect((await http().get('/children').set(bearer(b.token)).expect(200)).body).toEqual([]);
  });

  it('trainers and admins cannot manage children (parents only)', async () => {
    for (const role of ['TRAINER', 'ADMIN'] as const) {
      const u = await createUser(prisma, role);
      const { accessToken } = await tokensFor(app, u.email);
      await http().get('/children').set(bearer(accessToken)).expect(403);
    }
  });
});

describe('consents', () => {
  it('start with everything off, keep a history of real changes only', async () => {
    const { token } = await parentWithToken();
    const child = (await http().post('/children').set(bearer(token)).send(newChild()).expect(201))
      .body;

    const initial = await http()
      .get(`/children/${child.id}/consents`)
      .set(bearer(token))
      .expect(200);
    expect(initial.body.current).toEqual({
      PUBLISH_NAME: false,
      PUBLISH_IMAGE: false,
      PUBLISH_VOICE: false,
      PUBLISH_WORK: false,
    });
    expect(initial.body.history).toEqual([]);

    await http()
      .put(`/children/${child.id}/consents`)
      .set(bearer(token))
      .send({ PUBLISH_WORK: true })
      .expect(200);
    // repeating the same choice records nothing new
    await http()
      .put(`/children/${child.id}/consents`)
      .set(bearer(token))
      .send({ PUBLISH_WORK: true })
      .expect(200);
    const after = (
      await http()
        .put(`/children/${child.id}/consents`)
        .set(bearer(token))
        .send({ PUBLISH_WORK: false })
        .expect(200)
    ).body;

    expect(after.current.PUBLISH_WORK).toBe(false);
    expect(after.history.map((h: { granted: boolean }) => h.granted)).toEqual([false, true]);
  });

  it('history rows cannot be edited in the database', async () => {
    const row = await prisma.consentRecord.findFirstOrThrow();
    await expect(
      prisma.consentRecord.update({ where: { id: row.id }, data: { granted: !row.granted } }),
    ).rejects.toThrow(/cannot be changed/);
  });
});

describe('child sign-in', () => {
  async function childWithPin() {
    const p = await parentWithToken();
    const child = (await http().post('/children').set(bearer(p.token)).send(newChild()).expect(201))
      .body;
    await http()
      .put(`/children/${child.id}/pin`)
      .set(bearer(p.token))
      .send({ pin: ['cat', 'rocket', 'sun', 'cat'] })
      .expect(204);
    return { ...p, child };
  }

  it('username + picture PIN gives a child-scoped token that only works on child routes', async () => {
    const { child } = await childWithPin();
    const res = await http()
      .post('/auth/child-login')
      .send({ username: child.username.toUpperCase(), pin: ['cat', 'rocket', 'sun', 'cat'] })
      .expect(200);
    expect(res.body.child).toEqual({
      id: child.id,
      displayName: 'سارة',
      avatar: 'rocket',
      ageGroup: '7-9',
      interests: ['ROBOTICS', 'CODING'],
    });
    const claims = claimsOf(res.body.accessToken);
    expect(claims).toMatchObject({ sub: child.id, scope: 'child', roles: ['CHILD'], perms: [] });

    const t = res.body.accessToken;
    const me = await http().get('/child/me').set(bearer(t)).expect(200);
    expect(me.body).not.toHaveProperty('username');
    expect(JSON.stringify(me.body)).not.toMatch(/email|phone|parent/i);

    for (const path of ['/me', '/children', '/me/sessions', '/admin/users']) {
      const r = await http().get(path).set(bearer(t)).expect(403);
      expect(r.body.code).toBe('WRONG_SCOPE');
    }
  });

  it('adult tokens cannot use child routes', async () => {
    const { token } = await parentWithToken();
    await http().get('/child/me').set(bearer(token)).expect(403);
  });

  it(`wrong pictures are refused; ${MAX_FAILED_PINS} misses lock the child out`, async () => {
    const { child } = await childWithPin();
    const wrong = { username: child.username, pin: ['dog', 'dog', 'dog', 'dog'] };
    for (let i = 0; i < MAX_FAILED_PINS; i++) {
      const r = await http().post('/auth/child-login').send(wrong).expect(401);
      expect(r.body.code).toBe('INVALID_CREDENTIALS');
    }
    const locked = await http()
      .post('/auth/child-login')
      .send({ username: child.username, pin: ['cat', 'rocket', 'sun', 'cat'] })
      .expect(403);
    expect(locked.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('without a PIN, a child can only enter from the parent device', async () => {
    const { token } = await parentWithToken();
    const child = (await http().post('/children').set(bearer(token)).send(newChild()).expect(201))
      .body;
    const r = await http()
      .post('/auth/child-login')
      .send({ username: child.username, pin: ['cat', 'cat', 'cat', 'cat'] })
      .expect(403);
    expect(r.body.code).toBe('PIN_NOT_SET');

    const opened = await http()
      .post(`/children/${child.id}/session`)
      .set(bearer(token))
      .expect(200);
    expect(claimsOf(opened.body.accessToken)).toMatchObject({ sub: child.id, scope: 'child' });
    await http().get('/child/me').set(bearer(opened.body.accessToken)).expect(200);
  });

  it('child sessions refresh as child sessions, and end when the PIN changes or the child is deleted', async () => {
    const { child, token } = await childWithPin();
    const login = (
      await http()
        .post('/auth/child-login')
        .send({ username: child.username, pin: ['cat', 'rocket', 'sun', 'cat'] })
        .expect(200)
    ).body;

    const refreshed = (
      await http().post('/auth/refresh').send({ refreshToken: login.refreshToken }).expect(200)
    ).body;
    expect(claimsOf(refreshed.accessToken)).toMatchObject({ sub: child.id, scope: 'child' });

    await http()
      .put(`/children/${child.id}/pin`)
      .set(bearer(token))
      .send({ pin: ['moon', 'moon', 'star', 'tree'] })
      .expect(204);
    await http().post('/auth/refresh').send({ refreshToken: refreshed.refreshToken }).expect(401);

    const again = (
      await http()
        .post('/auth/child-login')
        .send({ username: child.username, pin: ['moon', 'moon', 'star', 'tree'] })
        .expect(200)
    ).body;
    await http().delete(`/children/${child.id}`).set(bearer(token)).expect(204);
    await http().post('/auth/refresh').send({ refreshToken: again.refreshToken }).expect(401);
    expect(await prisma.consentRecord.count({ where: { childId: child.id } })).toBe(0);
    expect(await prisma.childProfile.count({ where: { id: child.id } })).toBe(0);
  });

  it('disabling the parent ends the child sessions too', async () => {
    const { child, parent } = await childWithPin();
    const login = (
      await http()
        .post('/auth/child-login')
        .send({ username: child.username, pin: ['cat', 'rocket', 'sun', 'cat'] })
        .expect(200)
    ).body;
    await prisma.user.update({ where: { id: parent.id }, data: { status: 'DISABLED' } });
    await http().post('/auth/refresh').send({ refreshToken: login.refreshToken }).expect(401);
    const r = await http()
      .post('/auth/child-login')
      .send({ username: child.username, pin: ['cat', 'rocket', 'sun', 'cat'] })
      .expect(403);
    expect(r.body.code).toBe('ACCOUNT_DISABLED');
  });

  it('audits child actions without storing the child’s name', async () => {
    const { child, parent } = await childWithPin();
    const rows = await prisma.auditLog.findMany({ where: { targetId: child.id } });
    expect(rows.map((r) => r.action).sort()).toEqual(['child.created', 'child.pin_set']);
    expect(rows.every((r) => r.actorId === parent.id)).toBe(true);
    expect(JSON.stringify(rows)).not.toContain('سارة');
  });
});

describe('staff lookup of a parent’s children (for enrollment)', () => {
  it('admins see only id, name and age; the lookup is audited; others are refused', async () => {
    const { parent, token } = await parentWithToken();
    await http().post('/children').set(bearer(token)).send(newChild()).expect(201);
    const admin = await createUser(prisma, 'ADMIN');
    const { accessToken: adminToken } = await tokensFor(app, admin.email);

    const res = await http()
      .get(`/admin/users/${parent.id}/children`)
      .set(bearer(adminToken))
      .expect(200);
    expect(res.body).toHaveLength(1);
    expect(Object.keys(res.body[0]).sort()).toEqual(['ageGroup', 'birthYear', 'displayName', 'id']);
    const log = await prisma.auditLog.findFirst({
      where: { action: 'children.listed_by_staff', targetId: parent.id },
    });
    expect(log?.actorId).toBe(admin.id);

    // a parent, or a trainer, cannot use it
    await http().get(`/admin/users/${parent.id}/children`).set(bearer(token)).expect(403);
    const trainer = await createUser(prisma, 'TRAINER');
    const { accessToken: trainerToken } = await tokensFor(app, trainer.email);
    await http().get(`/admin/users/${parent.id}/children`).set(bearer(trainerToken)).expect(403);
  });
});
