import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common';
import { adminToken, bootApp, tokenFor } from './helpers';

let app: INestApplication;
let admin: string;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const rnd = () => Math.random().toString(36).slice(2, 8);
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const L = (ar: string, en = ar) => ({ ar, en });

const trainerId = randomUUID();
const otherTrainerId = randomUUID();
const trainer = (sub = trainerId) =>
  tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'], sub });
const kids = [
  { id: randomUUID(), parent: randomUUID(), name: 'ريم' },
  { id: randomUUID(), parent: randomUUID(), name: 'سلمان' },
];

let cohortId: string;
let sessions: { id: string; index: number }[];
let enrollments: Record<string, string>;
let lessonId: string;

beforeAll(async () => {
  app = await bootApp();
  admin = await adminToken();
  const program = (await http().get('/catalog/programs/smart-robotics-school').expect(200)).body;
  const course = (
    await http()
      .post('/admin/catalog/courses')
      .set(bearer(admin))
      .send({
        slug: `teach-course-${rnd()}`,
        programId: program.id,
        level: 'BEGINNER',
        ageMin: 8,
        ageMax: 11,
        name: L('روبوتات صغيرة', 'Little robots'),
        summary: L('دورة'),
        sessionsCount: 3,
        sessionMinutes: 60,
        durationWeeks: 3,
        deliveryMode: 'IN_PERSON',
        priceHalalas: 0,
      })
      .expect(201)
  ).body;
  const moduleId = (
    await http()
      .post(`/admin/catalog/courses/${course.id}/modules`)
      .set(bearer(admin))
      .send({ title: L('البداية') })
      .expect(201)
  ).body.id;
  lessonId = (
    await http()
      .post(`/admin/catalog/modules/${moduleId}/lessons`)
      .set(bearer(admin))
      .send({ type: 'TEXT', title: L('ما الروبوت؟'), body: L('نص'), published: true })
      .expect(201)
  ).body.id;
  await http()
    .post(`/admin/catalog/modules/${moduleId}/lessons`)
    .set(bearer(admin))
    .send({ type: 'TEXT', title: L('الحساسات'), body: L('نص'), published: true })
    .expect(201);
  const cohort = (
    await http()
      .post('/admin/catalog/cohorts')
      .set(bearer(admin))
      .send({
        courseId: course.id,
        capacity: 5,
        trainerId,
        trainerName: 'أ. خالد',
        schedule: {
          startsOn: inDays(3),
          weekdays: [0, 2],
          startTime: '16:00',
          count: 3,
          minutes: 60,
        },
      })
      .expect(201)
  ).body;
  cohortId = cohort.id;
  enrollments = {};
  for (const k of kids) {
    const e = (
      await http()
        .post(`/admin/catalog/cohorts/${cohortId}/enrollments`)
        .set(bearer(admin))
        .send({ childId: k.id, parentId: k.parent, childName: k.name })
        .expect(201)
    ).body;
    enrollments[k.name] = e.id;
  }
  // the first session took place yesterday (moved straight in the database: the API only plans ahead)
  const prisma = app.get(PrismaService);
  sessions = await prisma.cohortSession.findMany({
    where: { cohortId },
    orderBy: { index: 'asc' },
    select: { id: true, index: true },
  });
  await prisma.cohortSession.update({
    where: { id: sessions[0]!.id },
    data: { startsAt: new Date(Date.now() - 86_400_000) },
  });
  // one child finished one lesson
  await prisma.lessonProgress.create({
    data: {
      enrollmentId: enrollments['ريم']!,
      lessonId,
      status: 'COMPLETED',
      completedAt: new Date(),
    },
  });
});
afterAll(() => app.close());

describe('the trainer', () => {
  it('sees their own groups and week only', async () => {
    const mine = (
      await http()
        .get('/teach/cohorts')
        .set(bearer(await trainer()))
        .expect(200)
    ).body;
    const row = mine.find((c: { id: string }) => c.id === cohortId);
    expect(row).toMatchObject({
      students: 2,
      sessionsCount: 3,
      sessionsDone: 1,
      courseName: { en: 'Little robots' },
      nextSession: { index: 2, students: 2, marked: 0 },
    });
    // no parent details anywhere
    expect(JSON.stringify(mine)).not.toContain(kids[0]!.parent);

    const other = (
      await http()
        .get('/teach/cohorts')
        .set(bearer(await trainer(otherTrainerId)))
        .expect(200)
    ).body;
    expect(other.find((c: { id: string }) => c.id === cohortId)).toBeUndefined();

    const from = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const to = new Date(Date.now() + 40 * 86_400_000).toISOString();
    const week = (
      await http()
        .get('/teach/schedule')
        .query({ from, to })
        .set(bearer(await trainer()))
        .expect(200)
    ).body;
    expect(week.filter((s: { cohortId: string }) => s.cohortId === cohortId)).toHaveLength(3);
    await http()
      .get('/teach/schedule')
      .query({ from, to: new Date(Date.now() + 90 * 86_400_000).toISOString() })
      .set(bearer(await trainer()))
      .expect(400);
  });

  it('parents, children and other trainers are refused', async () => {
    const parent = await tokenFor({ roles: ['PARENT'], sub: kids[0]!.parent });
    await http().get('/teach/cohorts').set(bearer(parent)).expect(403);
    await http()
      .get(`/teach/cohorts/${cohortId}/report`)
      .set(bearer(await trainer(otherTrainerId)))
      .expect(403);
    await http()
      .get(`/teach/sessions/${sessions[0]!.id}/attendance`)
      .set(bearer(await trainer(otherTrainerId)))
      .expect(403);
  });

  it('takes attendance for a session that has started, not for a future one', async () => {
    const t = await trainer();
    const sheet = (
      await http().get(`/teach/sessions/${sessions[0]!.id}/attendance`).set(bearer(t)).expect(200)
    ).body;
    expect(sheet.canMark).toBe(true);
    expect(sheet.rows.map((r: { childName: string }) => r.childName)).toEqual(['ريم', 'سلمان']);

    const saved = (
      await http()
        .put(`/teach/sessions/${sessions[0]!.id}/attendance`)
        .set(bearer(t))
        .send({
          marks: [
            { enrollmentId: enrollments['ريم'], status: 'PRESENT' },
            { enrollmentId: enrollments['سلمان'], status: 'ABSENT', note: 'مريض' },
          ],
        })
        .expect(200)
    ).body;
    expect(saved.session.marked).toBe(2);
    expect(saved.rows[1]).toMatchObject({ status: 'ABSENT', note: 'مريض' });

    // a change of mind updates the same row
    await http()
      .put(`/teach/sessions/${sessions[0]!.id}/attendance`)
      .set(bearer(t))
      .send({ marks: [{ enrollmentId: enrollments['سلمان'], status: 'EXCUSED', note: 'مريض' }] })
      .expect(200);

    // the parent is told once about the absence (not about present children, not on re-saves)
    const absences = await app.get(PrismaService).outboxEvent.findMany({
      where: {
        type: 'lms.attendance.absent',
        payload: { path: ['parentId'], equals: kids[1]!.parent },
      },
    });
    expect(absences).toHaveLength(1);
    expect(absences[0]!.payload).toMatchObject({ childId: kids[1]!.id, childName: 'سلمان' });
    expect(
      await app.get(PrismaService).outboxEvent.count({
        where: {
          type: 'lms.attendance.absent',
          payload: { path: ['parentId'], equals: kids[0]!.parent },
        },
      }),
    ).toBe(0);

    // the next session is days away
    const future = (
      await http().get(`/teach/sessions/${sessions[1]!.id}/attendance`).set(bearer(t)).expect(200)
    ).body;
    expect(future.canMark).toBe(false);
    await http()
      .put(`/teach/sessions/${sessions[1]!.id}/attendance`)
      .set(bearer(t))
      .send({ marks: [{ enrollmentId: enrollments['ريم'], status: 'PRESENT' }] })
      .expect(409);

    // a child from elsewhere, an unknown status, a duplicate
    await http()
      .put(`/teach/sessions/${sessions[0]!.id}/attendance`)
      .set(bearer(t))
      .send({ marks: [{ enrollmentId: randomUUID(), status: 'PRESENT' }] })
      .expect(400);
    await http()
      .put(`/teach/sessions/${sessions[0]!.id}/attendance`)
      .set(bearer(t))
      .send({ marks: [{ enrollmentId: enrollments['ريم'], status: 'HERE' }] })
      .expect(400);
    await http()
      .put(`/teach/sessions/${sessions[0]!.id}/attendance`)
      .set(bearer(t))
      .send({
        marks: [
          { enrollmentId: enrollments['ريم'], status: 'PRESENT' },
          { enrollmentId: enrollments['ريم'], status: 'LATE' },
        ],
      })
      .expect(400);
  });

  it('the group report adds it all up', async () => {
    const r = (
      await http()
        .get(`/teach/cohorts/${cohortId}/report`)
        .set(bearer(await trainer()))
        .expect(200)
    ).body;
    expect(r.lessons).toHaveLength(2);
    expect(r.lessons[0]).toMatchObject({ id: lessonId, completed: 1 });
    expect(r.sessions.map((s: { past: boolean }) => s.past)).toEqual([true, false, false]);
    const [reem, salman] = r.students;
    expect(reem).toMatchObject({
      childName: 'ريم',
      completedLessons: 1,
      progressPercent: 50,
      attendance: { present: 1, rate: 100 },
      quizAverage: null,
    });
    expect(salman).toMatchObject({ progressPercent: 0, attendance: { excused: 1, rate: 0 } });
    expect(r.averages).toMatchObject({
      progress: 25,
      attendance: 50,
      quiz: null,
      assignment: null,
    });
    expect(JSON.stringify(r)).not.toContain(kids[1]!.parent);

    // an admin may open any group's report
    await http().get(`/teach/cohorts/${cohortId}/report`).set(bearer(admin)).expect(200);
  });

  it('once attendance exists the schedule can no longer be rebuilt', async () => {
    await http()
      .put(`/admin/catalog/cohorts/${cohortId}/schedule`)
      .set(bearer(admin))
      .send({ startsOn: inDays(10), weekdays: [1], startTime: '16:00', count: 3, minutes: 60 })
      .expect(409);
  });
});

describe('upcoming sessions for reminders (internal)', () => {
  it('needs the shared key, caps the window, and lists who to remind without contact data', async () => {
    const key = { 'x-internal-key': process.env.INTERNAL_API_KEY! };
    const s = await app
      .get(PrismaService)
      .cohortSession.findUniqueOrThrow({ where: { id: sessions[1]!.id } });
    const from = new Date(s.startsAt.getTime() - 3600_000).toISOString();
    const to = new Date(s.startsAt.getTime() + 3600_000).toISOString();

    await http().get('/internal/sessions/upcoming').query({ from, to }).expect(401);
    await http().get('/internal/sessions/upcoming').query({ from: 'x', to }).set(key).expect(400);
    await http()
      .get('/internal/sessions/upcoming')
      .query({ from, to: new Date(Date.parse(from) + 72 * 3600_000).toISOString() })
      .set(key)
      .expect(400);

    const list = (
      await http().get('/internal/sessions/upcoming').query({ from, to }).set(key).expect(200)
    ).body;
    const mine = list.find((x: { sessionId: string }) => x.sessionId === s.id);
    expect(mine).toMatchObject({ startsAt: s.startsAt.toISOString(), minutes: s.minutes });
    expect(mine.attendees.map((a: { childName: string }) => a.childName).sort()).toEqual(
      ['ريم', 'سلمان'].sort(),
    );
    expect(JSON.stringify(mine)).not.toMatch(/@/);
  });
});

describe('membership (internal, for members-only Smart Center content)', () => {
  it('lists children with a place in a group, and needs the shared key', async () => {
    const key = { 'x-internal-key': process.env.INTERNAL_API_KEY! };
    const stranger = randomUUID();
    await http()
      .post('/internal/children/membership')
      .send({ ids: [stranger] })
      .expect(401);
    await http()
      .post('/internal/children/membership')
      .set(key)
      .send({ ids: ['x'] })
      .expect(400);
    const res = await http()
      .post('/internal/children/membership')
      .set(key)
      .send({ ids: [kids[0]!.id, stranger] })
      .expect(200);
    expect(res.body).toEqual({ members: [kids[0]!.id] });
  });
});
