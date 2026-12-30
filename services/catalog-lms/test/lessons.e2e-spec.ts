import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { adminToken, bootApp, tinyPng, tokenFor } from './helpers';

let app: INestApplication;
let admin: string;
let courseId: string;
let courseSlug: string;
let cohortId: string;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const rnd = () => Math.random().toString(36).slice(2, 8);
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

/** A small but real PDF: the sniffer reads the "%PDF-" header. */
const tinyPdf = () => Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'latin1');

const child = { id: randomUUID(), parent: randomUUID() };
const childToken = () =>
  tokenFor({ roles: ['CHILD'], scope: 'child', sub: child.id, pid: child.parent });

const lesson = (over: Record<string, unknown> = {}) => ({
  type: 'TEXT',
  title: { ar: 'ما هو الروبوت؟', en: 'What is a robot?' },
  body: { ar: 'الروبوت آلة تستشعر وتفكر وتتحرك.', en: 'A robot senses, thinks and moves.' },
  durationMinutes: 10,
  published: true,
  ...over,
});

beforeAll(async () => {
  app = await bootApp();
  admin = await adminToken();
  const program = (await http().get('/catalog/programs/smart-vehicles-school').expect(200)).body;
  courseSlug = `lessons-course-${rnd()}`;
  courseId = (
    await http()
      .post('/admin/catalog/courses')
      .set(bearer(admin))
      .send({
        slug: courseSlug,
        programId: program.id,
        level: 'BEGINNER',
        ageMin: 7,
        ageMax: 9,
        name: { ar: 'سيارتي الذكية', en: 'My smart car' },
        summary: { ar: 'دورة', en: 'Course' },
        sessionsCount: 4,
        sessionMinutes: 60,
        durationWeeks: 2,
        deliveryMode: 'IN_PERSON',
        priceHalalas: 30000,
        published: true,
      })
      .expect(201)
  ).body.id;
  cohortId = (
    await http()
      .post('/admin/catalog/cohorts')
      .set(bearer(admin))
      .send({
        courseId,
        capacity: 2,
        published: true,
        schedule: {
          startsOn: inDays(20),
          weekdays: [1],
          startTime: '17:00',
          count: 4,
          minutes: 60,
        },
      })
      .expect(201)
  ).body.id;
});
afterAll(() => app.close());

describe('course content', () => {
  let m1: string;
  let m2: string;
  let textLesson: string;
  let fileLesson: string;
  let draftLesson: string;

  it('needs lessons.manage', async () => {
    const trainer = await tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'] });
    await http().get(`/admin/catalog/courses/${courseId}/outline`).set(bearer(trainer)).expect(403);
  });

  it('builds modules and lessons of every supported type', async () => {
    m1 = (
      await http()
        .post(`/admin/catalog/courses/${courseId}/modules`)
        .set(bearer(admin))
        .send({ title: { ar: 'البداية', en: 'Getting started' } })
        .expect(201)
    ).body.id;
    m2 = (
      await http()
        .post(`/admin/catalog/courses/${courseId}/modules`)
        .set(bearer(admin))
        .send({ title: { ar: 'الحركة', en: 'Moving' } })
        .expect(201)
    ).body.id;

    textLesson = (
      await http()
        .post(`/admin/catalog/modules/${m1}/lessons`)
        .set(bearer(admin))
        .send(lesson())
        .expect(201)
    ).body.id;

    const file = (
      await http()
        .post('/admin/catalog/lesson-files')
        .set(bearer(admin))
        .attach('file', tinyPdf(), 'ورقة العمل.pdf')
        .expect(201)
    ).body;
    expect(file).toMatchObject({ mime: 'application/pdf', name: 'ورقة العمل.pdf' });
    fileLesson = (
      await http()
        .post(`/admin/catalog/modules/${m1}/lessons`)
        .set(bearer(admin))
        .send(
          lesson({ type: 'FILE', fileId: file.id, title: { ar: 'ورقة العمل', en: 'Worksheet' } }),
        )
        .expect(201)
    ).body.id;

    await http()
      .post(`/admin/catalog/modules/${m2}/lessons`)
      .set(bearer(admin))
      .send(
        lesson({
          type: 'LIVE',
          liveUrl: 'https://us02web.zoom.us/j/123456',
          liveAt: '2027-03-01T17:00:00+03:00',
          title: { ar: 'لقاء مباشر', en: 'Live meeting' },
        }),
      )
      .expect(201);
    draftLesson = (
      await http()
        .post(`/admin/catalog/modules/${m2}/lessons`)
        .set(bearer(admin))
        .send(lesson({ published: false, title: { ar: 'مسودة', en: 'Draft' } }))
        .expect(201)
    ).body.id;

    const outline = (
      await http().get(`/admin/catalog/courses/${courseId}/outline`).set(bearer(admin)).expect(200)
    ).body;
    expect(outline.modules.map((m: { lessons: unknown[] }) => m.lessons.length)).toEqual([2, 2]);
  });

  it('reorders modules and lessons, and refuses partial orders', async () => {
    const o = (
      await http()
        .post(`/admin/catalog/courses/${courseId}/modules/order`)
        .set(bearer(admin))
        .send({ ids: [m2, m1] })
        .expect(200)
    ).body;
    expect(o.modules.map((m: { id: string }) => m.id)).toEqual([m2, m1]);
    await http()
      .post(`/admin/catalog/courses/${courseId}/modules/order`)
      .set(bearer(admin))
      .send({ ids: [m2, m1] })
      .expect(200);
    await http()
      .post(`/admin/catalog/courses/${courseId}/modules/order`)
      .set(bearer(admin))
      .send({ ids: [m1] })
      .expect(400);
    await http()
      .post(`/admin/catalog/courses/${courseId}/modules/order`)
      .set(bearer(admin))
      .send({ ids: [m1, m2] })
      .expect(200);
    const l = (
      await http()
        .post(`/admin/catalog/modules/${m1}/lessons/order`)
        .set(bearer(admin))
        .send({ ids: [fileLesson, textLesson] })
        .expect(200)
    ).body;
    expect(l.modules[0].lessons.map((x: { id: string }) => x.id)).toEqual([fileLesson, textLesson]);
    await http()
      .post(`/admin/catalog/modules/${m1}/lessons/order`)
      .set(bearer(admin))
      .send({ ids: [textLesson, fileLesson] })
      .expect(200);
  });

  it('validates lessons and files strictly', async () => {
    const post = (body: object) =>
      http().post(`/admin/catalog/modules/${m1}/lessons`).set(bearer(admin)).send(body);
    await post(lesson({ type: 'QUIZ' })).expect(409); // a published quiz needs questions first
    await post(lesson({ type: 'ACTIVITY' })).expect(400); // Step 18
    await post(lesson({ type: 'VIDEO' })).expect(400); // no file
    await post(lesson({ type: 'TEXT', body: { ar: '', en: 'only english' } })).expect(400);
    await post(lesson({ type: 'LIVE', liveUrl: 'https://evil.example/zoom.us' })).expect(400);
    await post(lesson({ type: 'LIVE', liveUrl: 'http://zoom.us/j/1' })).expect(400);
    await post(lesson({ type: 'LIVE', liveUrl: 'https://zoom.us.evil.example/j/1' })).expect(400);
    await post(lesson({ liveUrl: 'https://zoom.us/j/1' })).expect(400); // link on a text lesson
    await post(lesson({ type: 'FILE', fileId: randomUUID() })).expect(400);
    await post(lesson({ extra: 1 })).expect(400);
    // a PNG renamed to .pdf is stored as what it really is; a text file is refused
    const png = (
      await http()
        .post('/admin/catalog/lesson-files')
        .set(bearer(admin))
        .attach('file', tinyPng(), 'fake.pdf')
        .expect(201)
    ).body;
    expect(png.mime).toBe('image/png');
    await http()
      .post('/admin/catalog/lesson-files')
      .set(bearer(admin))
      .attach('file', Buffer.from('just some plain text here'), 'notes.pdf')
      .expect(400);
    // a file in use cannot be deleted; an unused one can
    await http().delete(`/admin/catalog/lesson-files/${png.id}`).set(bearer(admin)).expect(204);
  });

  describe('a child learning', () => {
    let enrollmentId: string;

    it('an outsider cannot see the course or its lessons', async () => {
      const t = await childToken();
      expect((await http().get('/learn/courses').set(bearer(t)).expect(200)).body).toEqual([]);
      await http().get(`/learn/courses/${courseSlug}`).set(bearer(t)).expect(404);
      await http().get(`/learn/lessons/${textLesson}`).set(bearer(t)).expect(404);
      // adult tokens are refused on the child API
      await http().get('/learn/courses').set(bearer(admin)).expect(403);
    });

    it('staff enroll the child; a seat is taken; duplicates and overbooking are refused', async () => {
      const body = { childId: child.id, parentId: child.parent, childName: 'سارة' };
      const e = (
        await http()
          .post(`/admin/catalog/cohorts/${cohortId}/enrollments`)
          .set(bearer(admin))
          .send(body)
          .expect(201)
      ).body;
      enrollmentId = e.id;
      expect(e).toMatchObject({ status: 'ACTIVE', source: 'MANUAL', progressPercent: 0 });
      await http()
        .post(`/admin/catalog/cohorts/${cohortId}/enrollments`)
        .set(bearer(admin))
        .send(body)
        .expect(409);

      // capacity 2: one more fits, the third is refused
      await http()
        .post(`/admin/catalog/cohorts/${cohortId}/enrollments`)
        .set(bearer(admin))
        .send({ ...body, childId: randomUUID() })
        .expect(201);
      await http()
        .post(`/admin/catalog/cohorts/${cohortId}/enrollments`)
        .set(bearer(admin))
        .send({ ...body, childId: randomUUID() })
        .expect(409);
      const cohort = (
        await http().get(`/admin/catalog/cohorts/${cohortId}`).set(bearer(admin)).expect(200)
      ).body;
      expect(cohort).toMatchObject({ seatsTaken: 2, availability: 'full' });
      // a group with enrolled children cannot be deleted
      await http().delete(`/admin/catalog/cohorts/${cohortId}`).set(bearer(admin)).expect(409);
      // trainers cannot enroll
      const trainer = await tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'] });
      await http()
        .post(`/admin/catalog/cohorts/${cohortId}/enrollments`)
        .set(bearer(trainer))
        .send(body)
        .expect(403);
    });

    it('sees the course with published lessons only, opens and completes them', async () => {
      const t = await childToken();
      const courses = (await http().get('/learn/courses').set(bearer(t)).expect(200)).body;
      expect(courses).toHaveLength(1);
      expect(courses[0]).toMatchObject({
        totalLessons: 3,
        completedLessons: 0,
        progressPercent: 0,
        nextLessonId: textLesson,
      });

      const outline = (await http().get(`/learn/courses/${courseSlug}`).set(bearer(t)).expect(200))
        .body;
      const ids = outline.modules.flatMap((m: { lessons: { id: string }[] }) =>
        m.lessons.map((l) => l.id),
      );
      expect(ids).not.toContain(draftLesson);
      await http().get(`/learn/lessons/${draftLesson}`).set(bearer(t)).expect(404);

      const opened = (await http().get(`/learn/lessons/${textLesson}`).set(bearer(t)).expect(200))
        .body;
      expect(opened).toMatchObject({
        status: 'IN_PROGRESS',
        previousLessonId: null,
        nextLessonId: fileLesson,
        courseSlug,
      });
      expect(opened.body.ar).toContain('الروبوت');

      const done = (
        await http().post(`/learn/lessons/${textLesson}/complete`).set(bearer(t)).expect(200)
      ).body;
      expect(done).toEqual({ status: 'COMPLETED', nextLessonId: fileLesson });
      // opening again never moves it back
      expect(
        (await http().get(`/learn/lessons/${textLesson}`).set(bearer(t)).expect(200)).body.status,
      ).toBe('COMPLETED');

      const after = (await http().get('/learn/courses').set(bearer(t)).expect(200)).body[0];
      expect(after).toMatchObject({
        completedLessons: 1,
        progressPercent: 33,
        nextLessonId: fileLesson,
      });
      const list = (
        await http()
          .get(`/admin/catalog/cohorts/${cohortId}/enrollments`)
          .set(bearer(admin))
          .expect(200)
      ).body;
      expect(list.find((x: { id: string }) => x.id === enrollmentId).progressPercent).toBe(33);
    });

    it('downloads the lesson file, also by byte range', async () => {
      const t = await childToken();
      const full = await http().get(`/learn/lessons/${fileLesson}/file`).set(bearer(t)).expect(200);
      expect(full.headers['content-type']).toBe('application/pdf');
      expect(full.headers['x-content-type-options']).toBe('nosniff');
      expect(full.headers['content-disposition']).toContain(encodeURIComponent('ورقة العمل.pdf'));
      const part = await http()
        .get(`/learn/lessons/${fileLesson}/file`)
        .set(bearer(t))
        .set('range', 'bytes=0-3')
        .expect(206);
      expect(part.headers['content-range']).toMatch(/^bytes 0-3\//);
      // another child cannot fetch it
      const other = await tokenFor({ roles: ['CHILD'], scope: 'child' });
      await http().get(`/learn/lessons/${fileLesson}/file`).set(bearer(other)).expect(404);
    });

    it('keeps lessons children started; cancelling frees the seat and closes access', async () => {
      await http().delete(`/admin/catalog/lessons/${textLesson}`).set(bearer(admin)).expect(409);
      await http().delete(`/admin/catalog/modules/${m1}`).set(bearer(admin)).expect(409);
      await http().delete(`/admin/catalog/lessons/${draftLesson}`).set(bearer(admin)).expect(204);

      await http()
        .post(`/admin/catalog/enrollments/${enrollmentId}/cancel`)
        .set(bearer(admin))
        .expect(204);
      await http()
        .post(`/admin/catalog/enrollments/${enrollmentId}/cancel`)
        .set(bearer(admin))
        .expect(409);
      const cohort = (
        await http().get(`/admin/catalog/cohorts/${cohortId}`).set(bearer(admin)).expect(200)
      ).body;
      expect(cohort.seatsTaken).toBe(1);
      const t = await childToken();
      await http().get(`/learn/lessons/${textLesson}`).set(bearer(t)).expect(404);

      // re-enrolling brings the progress back
      await http()
        .post(`/admin/catalog/cohorts/${cohortId}/enrollments`)
        .set(bearer(admin))
        .send({ childId: child.id, parentId: child.parent, childName: 'سارة' })
        .expect(201);
      expect(
        (await http().get('/learn/courses').set(bearer(t)).expect(200)).body[0].completedLessons,
      ).toBe(1);
    });
  });
});

describe('kids dashboard and video resume', () => {
  const kid = { id: randomUUID(), parent: randomUUID() };
  const kidToken = () =>
    tokenFor({ roles: ['CHILD'], scope: 'child', sub: kid.id, pid: kid.parent });
  /** Enough of an MP4 for the type check: the "ftyp" box at byte 4. */
  const tinyMp4 = () =>
    Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypisom'), Buffer.alloc(32)]);
  let course: string;
  let slug: string;
  let cohort: string;
  let text1: string;
  let text2: string;
  let video: string;

  beforeAll(async () => {
    const program = (await http().get('/catalog/programs/ai-school').expect(200)).body;
    slug = `dash-${rnd()}`;
    course = (
      await http()
        .post('/admin/catalog/courses')
        .set(bearer(admin))
        .send({
          slug,
          programId: program.id,
          level: 'BEGINNER',
          ageMin: 7,
          ageMax: 9,
          name: { ar: 'ذكائي الأول', en: 'My first AI' },
          summary: { ar: 'دورة', en: 'Course' },
          sessionsCount: 4,
          sessionMinutes: 60,
          durationWeeks: 2,
          deliveryMode: 'ONLINE',
          priceHalalas: 0,
        })
        .expect(201)
    ).body.id;
    const m = (
      await http()
        .post(`/admin/catalog/courses/${course}/modules`)
        .set(bearer(admin))
        .send({ title: { ar: 'وحدة', en: 'Unit' } })
        .expect(201)
    ).body.id;
    text1 = (
      await http()
        .post(`/admin/catalog/modules/${m}/lessons`)
        .set(bearer(admin))
        .send(lesson({ durationMinutes: 30 }))
        .expect(201)
    ).body.id;
    text2 = (
      await http()
        .post(`/admin/catalog/modules/${m}/lessons`)
        .set(bearer(admin))
        .send(lesson({ durationMinutes: 30 }))
        .expect(201)
    ).body.id;
    const mp4 = (
      await http()
        .post('/admin/catalog/lesson-files')
        .set(bearer(admin))
        .attach('file', tinyMp4(), 'clip.mp4')
        .expect(201)
    ).body;
    expect(mp4.mime).toBe('video/mp4');
    video = (
      await http()
        .post(`/admin/catalog/modules/${m}/lessons`)
        .set(bearer(admin))
        .send(lesson({ type: 'VIDEO', fileId: mp4.id, body: { ar: '', en: '' } }))
        .expect(201)
    ).body.id;
    cohort = (
      await http()
        .post('/admin/catalog/cohorts')
        .set(bearer(admin))
        .send({
          courseId: course,
          capacity: 5,
          schedule: {
            startsOn: inDays(3),
            weekdays: [0, 3],
            startTime: '16:00',
            count: 4,
            minutes: 45,
          },
        })
        .expect(201)
    ).body.id;
    await http()
      .post(`/admin/catalog/cohorts/${cohort}/enrollments`)
      .set(bearer(admin))
      .send({ childId: kid.id, parentId: kid.parent, childName: 'نور' })
      .expect(201);
  });

  it('starts empty but shows the course and the next classes', async () => {
    const d = (
      await http()
        .get('/learn/dashboard')
        .set(bearer(await kidToken()))
        .expect(200)
    ).body;
    expect(d.courses.map((c: { course: { slug: string } }) => c.course.slug)).toEqual([slug]);
    expect(d.stats).toEqual({
      lessonsCompleted: 0,
      coursesCompleted: 0,
      minutesLearned: 0,
      currentStreak: 0,
    });
    expect(d.nextSessions).toHaveLength(3);
    expect(d.nextSessions[0]).toMatchObject({ minutes: 45, courseSlug: slug });
    expect(d.week).toHaveLength(7);
    expect(d.continueLesson).toBeNull();
    expect(d.achievements.every((a: { earned: boolean }) => !a.earned)).toBe(true);
  });

  it('tracks learning: continue, stats, week, achievements, finished course', async () => {
    const t = await kidToken();
    await http().get(`/learn/lessons/${text1}`).set(bearer(t)).expect(200);
    let d = (await http().get('/learn/dashboard').set(bearer(t)).expect(200)).body;
    expect(d.continueLesson).toMatchObject({ lessonId: text1, courseSlug: slug });

    for (const id of [text1, text2, video])
      await http().post(`/learn/lessons/${id}/complete`).set(bearer(t)).expect(200);
    d = (await http().get('/learn/dashboard').set(bearer(t)).expect(200)).body;
    expect(d.stats).toMatchObject({
      lessonsCompleted: 3,
      coursesCompleted: 1,
      minutesLearned: 70,
      currentStreak: 1,
    });
    expect(d.week[6].lessons).toBe(3); // today
    expect(d.continueLesson).toBeNull();
    const a = Object.fromEntries(d.achievements.map((x: { key: string }) => [x.key, x]));
    expect(a['first-lesson'].earned).toBe(true);
    expect(a['first-course'].earned).toBe(true);
    expect(a['hour-of-learning'].earned).toBe(true);
    expect(a['five-lessons']).toMatchObject({ earned: false, current: 3 });

    // finishing again keeps the first completion date
    const before = a['first-lesson'].earnedAt;
    await http().post(`/learn/lessons/${text1}/complete`).set(bearer(t)).expect(200);
    d = (await http().get('/learn/dashboard').set(bearer(t)).expect(200)).body;
    expect(d.achievements.find((x: { key: string }) => x.key === 'first-lesson').earnedAt).toBe(
      before,
    );
  });

  it('remembers where a video stopped, only for videos', async () => {
    const t = await kidToken();
    await http()
      .put(`/learn/lessons/${video}/position`)
      .set(bearer(t))
      .send({ positionSec: 42 })
      .expect(200);
    expect(
      (await http().get(`/learn/lessons/${video}`).set(bearer(t)).expect(200)).body.positionSec,
    ).toBe(42);
    await http()
      .put(`/learn/lessons/${text1}/position`)
      .set(bearer(t))
      .send({ positionSec: 5 })
      .expect(400);
    await http()
      .put(`/learn/lessons/${video}/position`)
      .set(bearer(t))
      .send({ positionSec: -1 })
      .expect(400);
    await http()
      .put(`/learn/lessons/${video}/position`)
      .set(bearer(t))
      .send({ positionSec: 'x' })
      .expect(400);
    // another child cannot touch it
    const other = await tokenFor({ roles: ['CHILD'], scope: 'child' });
    await http()
      .put(`/learn/lessons/${video}/position`)
      .set(bearer(other))
      .send({ positionSec: 1 })
      .expect(404);
  });
});
