import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common';
import { adminToken, bootApp, tokenFor } from './helpers';

let app: INestApplication;
let admin: string;
let courseId: string;
let courseSlug: string;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const rnd = () => Math.random().toString(36).slice(2, 8);
const TRAINER_ID = '7c1f0a2e-4b8d-4a3e-9f61-2d5c8b7e1a90';

/** A YYYY-MM-DD date `days` from today (UTC). */
const inDays = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const cohortBody = (over: Record<string, unknown> = {}) => ({
  courseId,
  trainerId: TRAINER_ID,
  trainerName: 'أ. ريم العتيبي',
  location: { ar: 'مقر الأكاديمية، الرياض', en: 'Academy campus, Riyadh' },
  capacity: 12,
  published: true,
  schedule: { startsOn: inDays(30), weekdays: [0, 2], startTime: '16:00', count: 8, minutes: 90 },
  ...over,
});

const settings = (c: Record<string, unknown>, over: Record<string, unknown> = {}) => ({
  trainerId: c.trainerId,
  trainerName: c.trainerName ?? '',
  location: c.location,
  capacity: c.capacity,
  enrollmentOpensAt: c.enrollmentOpensAt,
  enrollmentClosesAt: c.enrollmentClosesAt,
  published: c.published,
  status: c.status,
  ...over,
});

beforeAll(async () => {
  app = await bootApp();
  admin = await adminToken();
  const program = (await http().get('/catalog/programs/humanoid-lab').expect(200)).body;
  courseSlug = `cohort-course-${rnd()}`;
  const course = await http()
    .post('/admin/catalog/courses')
    .set(bearer(admin))
    .send({
      slug: courseSlug,
      programId: program.id,
      level: 'BEGINNER',
      ageMin: 7,
      ageMax: 9,
      name: { ar: 'روبوتي الأول', en: 'My first robot' },
      summary: { ar: 'دورة عملية', en: 'Hands-on' },
      sessionsCount: 8,
      sessionMinutes: 90,
      durationWeeks: 4,
      deliveryMode: 'IN_PERSON',
      priceHalalas: 45000,
      published: true,
    })
    .expect(201);
  courseId = course.body.id;
});
afterAll(() => app.close());

describe('cohorts', () => {
  it('needs catalog.manage', async () => {
    const trainer = await tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'] });
    await http().get('/admin/catalog/cohorts').set(bearer(trainer)).expect(403);
    await http().post('/admin/catalog/cohorts').send(cohortBody()).expect(401);
  });

  it('creates a cohort with its schedule and shows it on the course page', async () => {
    const c = (
      await http().post('/admin/catalog/cohorts').set(bearer(admin)).send(cohortBody()).expect(201)
    ).body;
    expect(c.sessions).toHaveLength(8);
    expect(c.sessions[0].startsAt.endsWith('T13:00:00.000Z')).toBe(true); // 16:00 Riyadh
    expect(c).toMatchObject({
      availability: 'open',
      seatsLeft: 12,
      startTime: '16:00',
      weekdays: [0, 2],
    });
    expect(c.startsAt).toBe(c.sessions[0].startsAt);
    expect(c.endsAt).toBe(c.sessions[7].startsAt);

    const course = (await http().get(`/catalog/courses/${courseSlug}`).expect(200)).body;
    expect(course.cohorts.map((h: { id: string }) => h.id)).toContain(c.id);
    const pub = course.cohorts.find((h: { id: string }) => h.id === c.id);
    expect(pub).toMatchObject({
      trainerName: 'أ. ريم العتيبي',
      sessionsCount: 8,
      availability: 'open',
    });
    // the public never sees internal fields
    expect(pub).not.toHaveProperty('trainerId');
    expect(pub).not.toHaveProperty('seatsTaken');
    expect(course).toMatchObject({ availability: 'open' });

    const open = (await http().get('/catalog/courses?availability=open').expect(200)).body;
    expect(open.map((x: { slug: string }) => x.slug)).toContain(courseSlug);
    const full = (await http().get('/catalog/courses?availability=full').expect(200)).body;
    expect(full.map((x: { slug: string }) => x.slug)).not.toContain(courseSlug);
  });

  it('hides unpublished and cancelled cohorts from the public', async () => {
    const draft = (
      await http()
        .post('/admin/catalog/cohorts')
        .set(bearer(admin))
        .send(cohortBody({ published: false }))
        .expect(201)
    ).body;
    let course = (await http().get(`/catalog/courses/${courseSlug}`).expect(200)).body;
    expect(course.cohorts.map((h: { id: string }) => h.id)).not.toContain(draft.id);

    await http()
      .put(`/admin/catalog/cohorts/${draft.id}`)
      .set(bearer(admin))
      .send(settings(draft, { published: true, status: 'CANCELLED' }))
      .expect(200);
    course = (await http().get(`/catalog/courses/${courseSlug}`).expect(200)).body;
    expect(course.cohorts.map((h: { id: string }) => h.id)).not.toContain(draft.id);
    // a cancelled cohort cannot reopen registration
    await http()
      .post(`/admin/catalog/cohorts/${draft.id}/enrollment`)
      .set(bearer(admin))
      .send({ open: true })
      .expect(409);
  });

  it('opens and closes registration, and an "opens at" date makes it upcoming', async () => {
    const opensAt = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const c = (
      await http()
        .post('/admin/catalog/cohorts')
        .set(bearer(admin))
        .send(cohortBody({ enrollmentOpensAt: opensAt }))
        .expect(201)
    ).body;
    expect(c.availability).toBe('upcoming');

    const closed = (
      await http()
        .post(`/admin/catalog/cohorts/${c.id}/enrollment`)
        .set(bearer(admin))
        .send({ open: false })
        .expect(200)
    ).body;
    expect(closed).toMatchObject({ availability: 'closed', enrollmentClosed: true });
    // opening now also drops the future opening date
    const opened = (
      await http()
        .post(`/admin/catalog/cohorts/${c.id}/enrollment`)
        .set(bearer(admin))
        .send({ open: true })
        .expect(200)
    ).body;
    expect(opened).toMatchObject({ availability: 'open', enrollmentOpensAt: null });
  });

  it('is full when seats are taken, and capacity cannot drop below taken seats', async () => {
    const c = (
      await http()
        .post('/admin/catalog/cohorts')
        .set(bearer(admin))
        .send(cohortBody({ capacity: 3 }))
        .expect(201)
    ).body;
    // seats are taken by enrollments in Step 16; simulate that directly
    await app.get(PrismaService).cohort.update({ where: { id: c.id }, data: { seatsTaken: 3 } });
    expect(
      (await http().get(`/admin/catalog/cohorts/${c.id}`).set(bearer(admin)).expect(200)).body,
    ).toMatchObject({
      availability: 'full',
      seatsLeft: 0,
    });
    await http()
      .put(`/admin/catalog/cohorts/${c.id}`)
      .set(bearer(admin))
      .send(settings(c, { capacity: 2 }))
      .expect(409);
    await http()
      .put(`/admin/catalog/cohorts/${c.id}`)
      .set(bearer(admin))
      .send(settings(c, { capacity: 5 }))
      .expect(200);
    // and a cohort with enrolled children cannot be deleted
    await http().delete(`/admin/catalog/cohorts/${c.id}`).set(bearer(admin)).expect(409);
  });

  it('reschedules the whole cohort or moves one session', async () => {
    const c = (
      await http().post('/admin/catalog/cohorts').set(bearer(admin)).send(cohortBody()).expect(201)
    ).body;
    const re = (
      await http()
        .put(`/admin/catalog/cohorts/${c.id}/schedule`)
        .set(bearer(admin))
        .send({ startsOn: inDays(40), weekdays: [4], startTime: '10:00', count: 3, minutes: 60 })
        .expect(200)
    ).body;
    expect(re.sessions).toHaveLength(3);
    expect(re).toMatchObject({ weekdays: [4], startTime: '10:00' });

    // move the last session one week later: the cohort's end moves with it
    const last = re.sessions[2];
    const later = new Date(new Date(last.startsAt).getTime() + 7 * 86_400_000).toISOString();
    const moved = (
      await http()
        .patch(`/admin/catalog/cohorts/${c.id}/sessions/${last.id}`)
        .set(bearer(admin))
        .send({ startsAt: later, minutes: 75 })
        .expect(200)
    ).body;
    expect(moved.endsAt).toBe(later);
    // a session of another cohort is not reachable through this cohort
    const other = (
      await http().post('/admin/catalog/cohorts').set(bearer(admin)).send(cohortBody()).expect(201)
    ).body;
    await http()
      .patch(`/admin/catalog/cohorts/${c.id}/sessions/${other.sessions[0].id}`)
      .set(bearer(admin))
      .send({ startsAt: later, minutes: 60 })
      .expect(404);

    await http().delete(`/admin/catalog/cohorts/${other.id}`).set(bearer(admin)).expect(204);
    await http().get(`/admin/catalog/cohorts/${other.id}`).set(bearer(admin)).expect(404);
  });

  it('validates strictly', async () => {
    const post = (body: object) =>
      http().post('/admin/catalog/cohorts').set(bearer(admin)).send(body);
    await post(cohortBody({ capacity: 0 })).expect(400);
    await post(cohortBody({ capacity: 500 })).expect(400);
    await post(cohortBody({ trainerName: '' })).expect(400); // trainer chosen without a name
    await post(cohortBody({ courseId: '00000000-0000-4000-8000-000000000000' })).expect(400);
    await post(
      cohortBody({
        schedule: {
          startsOn: '2027-02-30',
          weekdays: [0],
          startTime: '16:00',
          count: 2,
          minutes: 60,
        },
      }),
    ).expect(400);
    await post(
      cohortBody({
        schedule: { startsOn: inDays(3), weekdays: [7], startTime: '16:00', count: 2, minutes: 60 },
      }),
    ).expect(400);
    await post(
      cohortBody({
        schedule: {
          startsOn: inDays(3),
          weekdays: [1, 1],
          startTime: '16:00',
          count: 2,
          minutes: 60,
        },
      }),
    ).expect(400);
    await post(
      cohortBody({
        schedule: { startsOn: inDays(3), weekdays: [1], startTime: '25:00', count: 2, minutes: 60 },
      }),
    ).expect(400);
    await post(
      cohortBody({
        enrollmentOpensAt: '2027-01-10T00:00:00Z',
        enrollmentClosesAt: '2027-01-01T00:00:00Z',
      }),
    ).expect(400);
    await post(cohortBody({ enrollmentOpensAt: 'next week' })).expect(400);
    await post(cohortBody({ seatsTaken: 5 })).expect(400); // not settable by the API
  });

  it('a course with cohorts cannot be deleted', async () => {
    await http().delete(`/admin/catalog/courses/${courseId}`).set(bearer(admin)).expect(409);
  });

  it('lists cohorts for a course', async () => {
    const list = (
      await http().get(`/admin/catalog/cohorts?courseId=${courseId}`).set(bearer(admin)).expect(200)
    ).body;
    expect(list.length).toBeGreaterThanOrEqual(4);
    expect(list.every((c: { course: { id: string } }) => c.course.id === courseId)).toBe(true);
  });
});
