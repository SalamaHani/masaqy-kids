import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { adminToken, bootApp, tokenFor } from './helpers';

let app: INestApplication;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

beforeAll(async () => {
  app = await bootApp();
});
afterAll(() => app.close());

describe('admin reports (lms)', () => {
  it('needs reports.read; trainers and parents are refused', async () => {
    await http()
      .get('/admin/reports/lms')
      .set(bearer(await tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'] })))
      .expect(403);
    await http()
      .get('/admin/reports/lms')
      .set(bearer(await tokenFor({})))
      .expect(403);
    const viewer = await tokenFor({ roles: ['ADMIN'], perms: ['reports.read'] });
    const r = (await http().get('/admin/reports/lms').set(bearer(viewer)).expect(200)).body;
    expect(r).toMatchObject({
      programs: expect.any(Number),
      coursesPublished: expect.any(Number),
      attendance: expect.objectContaining({ rate: expect.any(Number) }),
      pending: expect.objectContaining({
        openTickets: expect.any(Number),
        stuckEvents: expect.any(Number),
      }),
    });
    expect(Array.isArray(r.courses)).toBe(true);
    // the default period is the last 30 days, end exclusive
    expect((Date.parse(r.to) - Date.parse(r.from)) / 86_400_000).toBe(30);
  });

  it('checks the period', async () => {
    const admin = await adminToken();
    await http().get('/admin/reports/lms?from=2026-13-01').set(bearer(admin)).expect(400);
    await http()
      .get('/admin/reports/lms?from=2026-12-05&to=2026-12-01')
      .set(bearer(admin))
      .expect(400);
    await http()
      .get('/admin/reports/lms?from=2024-01-01&to=2026-12-01')
      .set(bearer(admin))
      .expect(400);
    const r = (
      await http()
        .get('/admin/reports/lms?from=2026-01-01&to=2026-12-31')
        .set(bearer(admin))
        .expect(200)
    ).body;
    expect(r.from).toBe('2026-01-01T00:00:00.000Z');
    expect(r.to).toBe('2027-01-01T00:00:00.000Z');
  });
});
