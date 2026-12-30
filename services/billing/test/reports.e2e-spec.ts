import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { adminToken, bootApp, FakeMoyasar, FakePeers, tokenFor } from './helpers';

let app: INestApplication;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

beforeAll(async () => {
  app = await bootApp(new FakeMoyasar(), new FakePeers());
});
afterAll(() => app.close());

describe('admin reports (billing)', () => {
  it('needs reports.read and payments.read', async () => {
    await http()
      .get('/admin/reports/billing')
      .set(bearer(await tokenFor({ roles: ['ADMIN'], perms: ['reports.read'] })))
      .expect(403);
    await http().get('/admin/reports/billing').set(bearer(await tokenFor({}))).expect(403);
    const r = (await http().get('/admin/reports/billing').set(bearer(await adminToken())).expect(200)).body;
    expect(r).toMatchObject({
      revenue: expect.any(Number),
      refunded: expect.any(Number),
      currency: 'SAR',
      pending: expect.objectContaining({ unconfirmedSeats: expect.any(Number) }),
    });
    expect(Array.isArray(r.byCourse)).toBe(true);
  });
});
