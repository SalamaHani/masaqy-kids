import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaClient } from '../generated/prisma';
import { bootApp, createUser, tokensFor } from './helpers';

const prisma = new PrismaClient();
let app: INestApplication;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const key = () => ({ 'x-internal-key': process.env.INTERNAL_API_KEY! });

beforeAll(async () => {
  app = await bootApp();
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('internal child lookup (service to service)', () => {
  it('needs the shared key; a user token is not enough', async () => {
    const admin = await createUser(prisma, 'ADMIN');
    const { accessToken } = await tokensFor(app, admin.email);
    await http().post('/internal/children/lookup').send({ ids: [] }).expect(401);
    await http()
      .post('/internal/children/lookup')
      .set({ 'x-internal-key': 'x'.repeat(40) })
      .send({ ids: [] })
      .expect(401);
    await http()
      .post('/internal/children/lookup')
      .set(bearer(accessToken))
      .send({ ids: [] })
      .expect(401);
  });

  it('returns names and the current consents, nothing about the parent but the id', async () => {
    const parent = await createUser(prisma, 'PARENT');
    const { accessToken } = await tokensFor(app, parent.email);
    const child = (
      await http()
        .post('/children')
        .set(bearer(accessToken))
        .send({
          displayName: 'نورة',
          birthYear: new Date().getFullYear() - 9,
          interests: ['ROBOTICS'],
          avatar: 'cat',
        })
        .expect(201)
    ).body;
    await http()
      .patch(`/children/${child.id}`)
      .set(bearer(accessToken))
      .send({ certificateName: 'نورة سعد العتيبي' })
      .expect(200)
      .expect((r) => expect(r.body.certificateName).toBe('نورة سعد العتيبي'));
    await http()
      .patch(`/children/${child.id}`)
      .set(bearer(accessToken))
      .send({ certificateName: 'Noura <script>' })
      .expect(400);
    // granted, then the name consent withdrawn: only the latest decision counts
    await http()
      .put(`/children/${child.id}/consents`)
      .set(bearer(accessToken))
      .send({ PUBLISH_WORK: true, PUBLISH_NAME: true })
      .expect(200);
    await http()
      .put(`/children/${child.id}/consents`)
      .set(bearer(accessToken))
      .send({ PUBLISH_NAME: false })
      .expect(200);

    const res = await http()
      .post('/internal/children/lookup')
      .set(key())
      .send({ ids: [child.id, randomUUID()] })
      .expect(200);
    expect(res.body).toEqual([
      {
        id: child.id,
        parentId: parent.id,
        displayName: 'نورة',
        birthYear: new Date().getFullYear() - 9,
        certificateName: 'نورة سعد العتيبي',
        consents: {
          PUBLISH_NAME: false,
          PUBLISH_IMAGE: false,
          PUBLISH_VOICE: false,
          PUBLISH_WORK: true,
        },
      },
    ]);
    expect(JSON.stringify(res.body)).not.toContain(parent.email);

    await http()
      .post('/internal/children/lookup')
      .set(key())
      .send({ ids: ['not-a-uuid'] })
      .expect(400);
  });
});

describe('internal user lookup (for the notifications service)', () => {
  it('needs the shared key, and returns the address, name, language and whether active', async () => {
    const parent = await createUser(prisma, 'PARENT');
    await prisma.user.update({ where: { id: parent.id }, data: { locale: 'en' } });
    const disabled = await createUser(prisma, 'PARENT');
    await prisma.user.update({ where: { id: disabled.id }, data: { status: 'DISABLED' } });

    await http()
      .post('/internal/users/lookup')
      .send({ ids: [parent.id] })
      .expect(401);
    await http()
      .post('/internal/users/lookup')
      .set(key())
      .send({ ids: ['nope'] })
      .expect(400);
    const res = await http()
      .post('/internal/users/lookup')
      .set(key())
      .send({ ids: [parent.id, disabled.id, randomUUID()] })
      .expect(200);
    const byId = new Map(res.body.map((u: { id: string }) => [u.id, u]));
    expect(res.body).toHaveLength(2);
    expect(byId.get(parent.id)).toEqual({
      id: parent.id,
      email: parent.email,
      name: expect.any(String),
      locale: 'en',
      active: true,
    });
    expect(byId.get(disabled.id)).toMatchObject({ locale: 'ar', active: false });
    // nothing secret leaves identity
    expect(JSON.stringify(res.body)).not.toMatch(/password|hash|phone/i);
  });
});
