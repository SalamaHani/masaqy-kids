import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common';
import { adminToken, bootApp } from './helpers';

let app: INestApplication;
let admin: string;
let prisma: PrismaService;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const key = () => ({ 'x-internal-key': process.env.INTERNAL_API_KEY! });
const rnd = () => Math.random().toString(36).slice(2, 8);
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const L = (ar: string, en = ar) => ({ ar, en });

let cohortId: string;
const kid = () => ({ childId: randomUUID(), parentId: randomUUID(), childName: 'سلمى', childAge: 9 });
const hold = (k: ReturnType<typeof kid>, orderId = randomUUID()) =>
  http()
    .post('/internal/enrollments/reserve')
    .set(key())
    .send({ ...k, orderId, cohortId, holdMinutes: 30 });

beforeAll(async () => {
  app = await bootApp();
  prisma = app.get(PrismaService);
  admin = await adminToken();
  const program = (await http().get('/catalog/programs/smart-robotics-school').expect(200)).body;
  const course = (
    await http()
      .post('/admin/catalog/courses')
      .set(bearer(admin))
      .send({
        slug: `paid-course-${rnd()}`,
        programId: program.id,
        level: 'BEGINNER',
        ageMin: 8,
        ageMax: 11,
        name: L('روبوت المشي', 'Walking robot'),
        summary: L('دورة'),
        sessionsCount: 2,
        sessionMinutes: 60,
        durationWeeks: 1,
        deliveryMode: 'IN_PERSON',
        priceHalalas: 45050,
        published: true,
      })
      .expect(201)
  ).body;
  cohortId = (
    await http()
      .post('/admin/catalog/cohorts')
      .set(bearer(admin))
      .send({
        courseId: course.id,
        capacity: 2,
        published: true,
        schedule: { startsOn: inDays(5), weekdays: [0, 3], startTime: '16:00', count: 2, minutes: 60 },
      })
      .expect(201)
  ).body.id;
});
afterAll(() => app.close());

describe('the public checkout details', () => {
  it('shows one published group with its course, price and session dates', async () => {
    const d = (await http().get(`/catalog/cohorts/${cohortId}`).expect(200)).body;
    expect(d.course).toMatchObject({ name: { en: 'Walking robot' }, priceHalalas: 45050 });
    expect(d.cohort).toMatchObject({ id: cohortId, availability: 'open', seatsLeft: 2 });
    expect(d.sessions).toHaveLength(2);
    await http().get(`/catalog/cohorts/${randomUUID()}`).expect(404);
  });
});

describe('seat holds for online checkout (billing only)', () => {
  it('needs the shared key; a user token is not enough', async () => {
    await http().post('/internal/enrollments/reserve').send({}).expect(401);
    await http().post('/internal/enrollments/reserve').set(bearer(admin)).send({}).expect(401);
  });

  it('holds a seat at the course price; age, duplicates and a full group are refused', async () => {
    const a = kid();
    const orderA = randomUUID();
    const res = (await hold(a, orderA).expect(200)).body;
    expect(res).toMatchObject({ priceHalalas: 45050, courseName: { en: 'Walking robot' } });
    const e = await prisma.enrollment.findUniqueOrThrow({ where: { id: res.enrollmentId } });
    expect(e).toMatchObject({ status: 'PENDING', source: 'PAYMENT', orderId: orderA });

    // a pending child does not appear as a learner anywhere
    expect((await http().get(`/catalog/cohorts/${cohortId}`).expect(200)).body.cohort.seatsLeft).toBe(1);
    expect(JSON.stringify((await hold(a).expect(409)).body)).toContain('PAYMENT_IN_PROGRESS');
    expect(JSON.stringify((await hold({ ...kid(), childAge: 5 }).expect(409)).body)).toContain('AGE');

    await hold(kid()).expect(200);
    expect(JSON.stringify((await hold(kid()).expect(409)).body)).toContain('FULL');

    // staff cannot cancel a paid place by hand: it goes through a refund
    const cancel = await http()
      .post(`/admin/catalog/enrollments/${res.enrollmentId}/cancel`)
      .set(bearer(admin))
      .expect(409);
    expect(JSON.stringify(cancel.body)).toContain('PAID_ENROLLMENT');
  });

  it('confirm makes the place real; release gives the seat back; both are safe twice', async () => {
    await prisma.enrollment.updateMany({ where: { cohortId }, data: { status: 'CANCELLED', holdExpiresAt: null } });
    await prisma.cohort.update({ where: { id: cohortId }, data: { seatsTaken: 0 } });

    const a = kid();
    const orderA = randomUUID();
    const { enrollmentId } = (await hold(a, orderA).expect(200)).body;
    await http()
      .post(`/internal/enrollments/${enrollmentId}/confirm`)
      .set(key())
      .send({ orderId: randomUUID() })
      .expect(404);
    for (let i = 0; i < 2; i++)
      await http().post(`/internal/enrollments/${enrollmentId}/confirm`).set(key()).send({ orderId: orderA }).expect(200);
    expect((await prisma.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } })).status).toBe('ACTIVE');

    // a refund releases the place
    for (let i = 0; i < 2; i++)
      await http().post(`/internal/enrollments/${enrollmentId}/release`).set(key()).send({ orderId: orderA }).expect(200);
    expect((await prisma.cohort.findUniqueOrThrow({ where: { id: cohortId } })).seatsTaken).toBe(0);
  });

  it('a late payment takes a seat again if one is free, otherwise SEAT_GONE', async () => {
    await prisma.cohort.update({ where: { id: cohortId }, data: { seatsTaken: 0 } });
    const late = kid();
    const orderLate = randomUUID();
    const { enrollmentId } = (await hold(late, orderLate).expect(200)).body;
    // the hold expired and was released
    await http().post(`/internal/enrollments/${enrollmentId}/release`).set(key()).send({ orderId: orderLate }).expect(200);
    // meanwhile two other children filled the group
    await hold(kid()).expect(200);
    await hold(kid()).expect(200);
    const gone = await http()
      .post(`/internal/enrollments/${enrollmentId}/confirm`)
      .set(key())
      .send({ orderId: orderLate })
      .expect(409);
    expect(JSON.stringify(gone.body)).toContain('SEAT_GONE');

    // with a free seat the late payment still gets the place
    const other = await prisma.enrollment.findFirstOrThrow({ where: { cohortId, status: 'PENDING' } });
    await http().post(`/internal/enrollments/${other.id}/release`).set(key()).send({ orderId: other.orderId }).expect(200);
    await http().post(`/internal/enrollments/${enrollmentId}/confirm`).set(key()).send({ orderId: orderLate }).expect(200);
    expect((await prisma.enrollment.findUniqueOrThrow({ where: { id: enrollmentId } })).status).toBe('ACTIVE');
  });
});
