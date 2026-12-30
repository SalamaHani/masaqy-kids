import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaClient } from '../generated/prisma';
import { bootApp, createUser, tokensFor } from './helpers';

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

describe('admin reports (identity)', () => {
  it('counts accounts for staff with reports.read only', async () => {
    const parent = await createUser(prisma, 'PARENT');
    await prisma.childProfile.create({
      data: {
        parentId: parent.id,
        displayName: 'Lina',
        birthYear: new Date().getUTCFullYear() - 8,
        avatar: 'fox',
        username: `${String.fromCharCode(97 + Math.floor(Math.random() * 26)).repeat(3)}-fox-${Math.floor(Math.random() * 9000) + 1000}`,
      },
    });
    const admin = await createUser(prisma, 'ADMIN');
    const { accessToken: adminToken } = await tokensFor(app, admin.email);
    const { accessToken: parentToken } = await tokensFor(app, parent.email);
    await http().get('/admin/reports/identity').set(bearer(parentToken)).expect(403);
    const r = (await http().get('/admin/reports/identity').set(bearer(adminToken)).expect(200))
      .body;
    expect(r.parents).toBeGreaterThanOrEqual(1);
    expect(r.newParents).toBeGreaterThanOrEqual(1);
    expect(r.newChildren).toBeGreaterThanOrEqual(1);
    expect(
      r.childrenByAge.find((b: { key: string }) => b.key === '7-9').count,
    ).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(r)).not.toContain(parent.email);
  });
});
