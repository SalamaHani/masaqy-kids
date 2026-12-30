import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { adminToken, bootApp, tinyPng, tokenFor } from './helpers';

let app: INestApplication;
let admin: string;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const rnd = () => Math.random().toString(36).slice(2, 8);
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const tinyPdf = () => Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'latin1');
const L = (ar: string, en = ar) => ({ ar, en });

const kid = { id: randomUUID(), parent: randomUUID() };
const kidToken = () => tokenFor({ roles: ['CHILD'], scope: 'child', sub: kid.id, pid: kid.parent });
const trainerId = randomUUID();
const trainer = () => tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'], sub: trainerId });

let cohortId: string;
let moduleId: string;
let quizLesson: string;
let nextLesson: string;

beforeAll(async () => {
  app = await bootApp();
  admin = await adminToken();
  const program = (await http().get('/catalog/programs/space-ai-school').expect(200)).body;
  const course = (
    await http()
      .post('/admin/catalog/courses')
      .set(bearer(admin))
      .send({
        slug: `quiz-course-${rnd()}`,
        programId: program.id,
        level: 'BEGINNER',
        ageMin: 8,
        ageMax: 11,
        name: L('نظامنا الشمسي', 'Our solar system'),
        summary: L('دورة'),
        sessionsCount: 4,
        sessionMinutes: 60,
        durationWeeks: 2,
        deliveryMode: 'ONLINE',
        priceHalalas: 0,
      })
      .expect(201)
  ).body;
  moduleId = (
    await http()
      .post(`/admin/catalog/courses/${course.id}/modules`)
      .set(bearer(admin))
      .send({ title: L('الكواكب') })
      .expect(201)
  ).body.id;
  quizLesson = (
    await http()
      .post(`/admin/catalog/modules/${moduleId}/lessons`)
      .set(bearer(admin))
      .send({ type: 'QUIZ', title: L('اختبار الكواكب'), published: false })
      .expect(201)
  ).body.id;
  nextLesson = (
    await http()
      .post(`/admin/catalog/modules/${moduleId}/lessons`)
      .set(bearer(admin))
      .send({ type: 'TEXT', title: L('بعد الاختبار'), body: L('نص'), published: true })
      .expect(201)
  ).body.id;
  cohortId = (
    await http()
      .post('/admin/catalog/cohorts')
      .set(bearer(admin))
      .send({
        courseId: course.id,
        capacity: 5,
        trainerId,
        trainerName: 'أ. سارة',
        schedule: { startsOn: inDays(2), weekdays: [0], startTime: '17:00', count: 2, minutes: 60 },
      })
      .expect(201)
  ).body.id;
  await http()
    .post(`/admin/catalog/cohorts/${cohortId}/enrollments`)
    .set(bearer(admin))
    .send({ childId: kid.id, parentId: kid.parent, childName: 'ليان' })
    .expect(201);
});
afterAll(() => app.close());

const QUIZ = {
  passPercent: 70,
  maxAttempts: 3,
  questions: [
    {
      kind: 'SINGLE',
      prompt: L('أكبر كوكب؟'),
      points: 2,
      options: [{ text: L('المريخ') }, { text: L('المشتري') }, { text: L('الأرض') }],
      correct: 1,
    },
    {
      kind: 'MULTIPLE',
      prompt: L('كواكب غازية؟'),
      options: [{ text: L('زحل') }, { text: L('عطارد') }, { text: L('نبتون') }],
      correct: [0, 2],
    },
    {
      kind: 'MATCHING',
      prompt: L('صل الكوكب بلونه'),
      pairs: [
        { left: L('المريخ'), right: L('أحمر') },
        { left: L('نبتون'), right: L('أزرق') },
      ],
    },
    {
      kind: 'ORDERING',
      prompt: L('رتّب من الأقرب للشمس'),
      items: [{ text: L('عطارد') }, { text: L('الزهرة') }, { text: L('الأرض') }],
    },
    { kind: 'SHORT', prompt: L('اسم نجمنا؟'), accepted: ['الشمس', 'sun'] },
  ],
};

describe('quizzes', () => {
  it('staff only; a quiz lesson needs questions before it can be published', async () => {
    await http()
      .put(`/admin/catalog/lessons/${quizLesson}/quiz`)
      .set(bearer(await trainer()))
      .send(QUIZ)
      .expect(403);
    await http()
      .put(`/admin/catalog/lessons/${quizLesson}`)
      .set(bearer(admin))
      .send({ type: 'QUIZ', title: L('اختبار الكواكب'), published: true })
      .expect(409);
    await http()
      .put(`/admin/catalog/lessons/${nextLesson}/quiz`)
      .set(bearer(admin))
      .send(QUIZ)
      .expect(400); // not a quiz lesson
  });

  it('validates the quiz strictly', async () => {
    const put = (body: object) =>
      http().put(`/admin/catalog/lessons/${quizLesson}/quiz`).set(bearer(admin)).send(body);
    await put({ ...QUIZ, questions: [{ ...QUIZ.questions[0], correct: 7 }] }).expect(400);
    await put({ ...QUIZ, questions: [{ ...QUIZ.questions[1], correct: [0, 0] }] }).expect(400);
    await put({
      ...QUIZ,
      questions: [{ ...QUIZ.questions[0], options: [{ text: L('وحيد') }] }],
    }).expect(400);
    await put({ ...QUIZ, questions: [{ kind: 'ESSAY', prompt: L('؟') }] }).expect(400);
    await put({ ...QUIZ, passPercent: 120 }).expect(400);
    await put({ ...QUIZ, questions: [{ ...QUIZ.questions[0], imageFileId: randomUUID() }] }).expect(
      400,
    );
  });

  it('saves the quiz, round-trips it, then publishes', async () => {
    const png = (
      await http()
        .post('/admin/catalog/lesson-files')
        .set(bearer(admin))
        .attach('file', tinyPng(), 'mars.png')
        .expect(201)
    ).body;
    const withImage = {
      ...QUIZ,
      questions: QUIZ.questions.map((x, i) => (i === 0 ? { ...x, imageFileId: png.id } : x)),
    };
    const saved = (
      await http()
        .put(`/admin/catalog/lessons/${quizLesson}/quiz`)
        .set(bearer(admin))
        .send(withImage)
        .expect(200)
    ).body;
    expect(saved.questions).toHaveLength(5);
    expect(saved.questions[0]).toMatchObject({ kind: 'SINGLE', correct: 1, imageFileId: png.id });
    expect(saved.questions[1].correct).toEqual([0, 2]);
    await http()
      .put(`/admin/catalog/lessons/${quizLesson}`)
      .set(bearer(admin))
      .send({ type: 'QUIZ', title: L('اختبار الكواكب'), published: true })
      .expect(200);
    // once published it cannot be emptied
    await http()
      .put(`/admin/catalog/lessons/${quizLesson}/quiz`)
      .set(bearer(admin))
      .send({ ...QUIZ, questions: [] })
      .expect(409);
  });

  it('a child gets the quiz without answers, cannot "finish" it by hand, and is graded on the server', async () => {
    const t = await kidToken();
    const quiz = (await http().get(`/learn/lessons/${quizLesson}/quiz`).set(bearer(t)).expect(200))
      .body;
    expect(quiz).toMatchObject({ passPercent: 70, maxAttempts: 3, attemptsUsed: 0, passed: false });
    const raw = JSON.stringify(quiz.questions);
    expect(raw).not.toContain('"correct"');
    expect(raw).not.toContain('accepted');
    expect(raw).not.toContain('الشمس');
    await http().post(`/learn/lessons/${quizLesson}/complete`).set(bearer(t)).expect(409);

    // the picture of an image question, but no other file through this route
    const imageId = quiz.questions[0].imageFileId;
    expect(imageId).toBeTruthy();
    await http()
      .get(`/learn/lessons/${quizLesson}/quiz/images/${imageId}`)
      .set(bearer(t))
      .expect(200)
      .expect('content-type', 'image/png');
    await http()
      .get(`/learn/lessons/${quizLesson}/quiz/images/${randomUUID()}`)
      .set(bearer(t))
      .expect(404);

    const [single, multiple, matching, ordering, short] = quiz.questions;
    // a weak first try: only the short answer right (with harmless spelling differences)
    const first = (
      await http()
        .post(`/learn/lessons/${quizLesson}/quiz/attempts`)
        .set(bearer(t))
        .send({ answers: { [short.id]: { kind: 'SHORT', text: ' الشَّمس ' } } })
        .expect(201)
    ).body;
    expect(first).toMatchObject({ number: 1, score: 1, maxScore: 6, passed: false });
    // the right answers are shown after submitting
    const singleResult = first.results.find(
      (r: { questionId: string }) => r.questionId === single.id,
    );
    const correctOption = single.content.options.find(
      (o: { id: string }) => o.id === singleResult.expected.optionId,
    );
    expect(correctOption.text.ar).toBe('المشتري');

    // the second try, built from what the first one taught
    const byText = (list: { id: string; text: { ar: string } }[], ar: string) =>
      list.find((o) => o.text.ar === ar)!.id;
    const answers = {
      [single.id]: { kind: 'SINGLE', optionId: byText(single.content.options, 'المشتري') },
      [multiple.id]: {
        kind: 'MULTIPLE',
        optionIds: [
          byText(multiple.content.options, 'زحل'),
          byText(multiple.content.options, 'نبتون'),
        ],
      },
      [matching.id]: {
        kind: 'MATCHING',
        matches: Object.fromEntries(
          matching.content.left.map((l: { id: string; text: { ar: string } }) => [
            l.id,
            byText(matching.content.right, l.text.ar === 'المريخ' ? 'أحمر' : 'أزرق'),
          ]),
        ),
      },
      [ordering.id]: {
        kind: 'ORDERING',
        order: ['عطارد', 'الزهرة', 'الأرض'].map((ar) => byText(ordering.content.items, ar)),
      },
      [short.id]: { kind: 'SHORT', text: 'sun' },
    };
    const second = (
      await http()
        .post(`/learn/lessons/${quizLesson}/quiz/attempts`)
        .set(bearer(t))
        .send({ answers })
        .expect(201)
    ).body;
    expect(second).toMatchObject({ number: 2, score: 6, percent: 100, passed: true });

    // passing completed the lesson
    const courses = (await http().get('/learn/courses').set(bearer(t)).expect(200)).body;
    const outline = (
      await http().get(`/learn/courses/${courses[0].course.slug}`).set(bearer(t)).expect(200)
    ).body;
    expect(outline.modules[0].lessons.find((l: { id: string }) => l.id === quizLesson).status).toBe(
      'COMPLETED',
    );

    // the attempt limit holds
    await http()
      .post(`/learn/lessons/${quizLesson}/quiz/attempts`)
      .set(bearer(t))
      .send({ answers: {} })
      .expect(201);
    await http()
      .post(`/learn/lessons/${quizLesson}/quiz/attempts`)
      .set(bearer(t))
      .send({ answers: {} })
      .expect(409);
    const after = (await http().get(`/learn/lessons/${quizLesson}/quiz`).set(bearer(t)).expect(200))
      .body;
    expect(after).toMatchObject({ attemptsUsed: 3, bestPercent: 100, passed: true });

    // bad answer shapes are refused; another child cannot see the quiz
    await http()
      .post(`/learn/lessons/${quizLesson}/quiz/attempts`)
      .set(bearer(t))
      .send({ answers: { x: 1 } })
      .expect(400);
    const other = await tokenFor({ roles: ['CHILD'], scope: 'child' });
    await http().get(`/learn/lessons/${quizLesson}/quiz`).set(bearer(other)).expect(404);
  });
});

describe('assignments', () => {
  let assignmentId: string;

  it('the group trainer and admins manage assignments; another trainer cannot', async () => {
    const body = {
      title: L('ارسم مدار الأرض'),
      instructions: L('ارسم وصوّر رسمتك.'),
      dueAt: new Date(Date.now() + 86_400_000).toISOString(),
      maxScore: 10,
      published: true,
    };
    const created = (
      await http()
        .post(`/admin/catalog/cohorts/${cohortId}/assignments`)
        .set(bearer(await trainer()))
        .send(body)
        .expect(201)
    ).body;
    assignmentId = created.id;
    expect(created).toMatchObject({ maxScore: 10, published: true });
    const stranger = await tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'] });
    await http()
      .get(`/admin/catalog/cohorts/${cohortId}/assignments`)
      .set(bearer(stranger))
      .expect(403);
    await http()
      .get(`/admin/catalog/cohorts/${cohortId}/assignments`)
      .set(bearer(admin))
      .expect(200);
    const parent = await tokenFor({ roles: ['PARENT'] });
    await http().get(`/admin/catalog/assignments/${assignmentId}`).set(bearer(parent)).expect(403);
    await http()
      .post(`/admin/catalog/cohorts/${cohortId}/assignments`)
      .set(bearer(admin))
      .send({ ...body, maxScore: 0 })
      .expect(400);
  });

  it('a child uploads a file, submits, may resubmit until reviewed, and reads the feedback', async () => {
    const t = await kidToken();
    const list = (await http().get('/learn/assignments').set(bearer(t)).expect(200)).body;
    expect(list.map((a: { id: string }) => a.id)).toContain(assignmentId);

    await http()
      .post('/learn/submission-files')
      .set(bearer(t))
      .attach('file', Buffer.from('plain text, not allowed'), 'x.pdf')
      .expect(400);
    const pdf = (
      await http()
        .post('/learn/submission-files')
        .set(bearer(t))
        .attach('file', tinyPdf(), 'رسمتي.pdf')
        .expect(201)
    ).body;
    expect(pdf).toMatchObject({ mime: 'application/pdf', name: 'رسمتي.pdf' });

    await http()
      .put(`/learn/assignments/${assignmentId}/submission`)
      .set(bearer(t))
      .send({ text: '', fileIds: [] })
      .expect(400);
    const sent = (
      await http()
        .put(`/learn/assignments/${assignmentId}/submission`)
        .set(bearer(t))
        .send({ text: 'رسمت المدار', fileIds: [pdf.id] })
        .expect(200)
    ).body;
    expect(sent.submission).toMatchObject({
      status: 'SUBMITTED',
      late: false,
      files: [{ id: pdf.id }],
    });
    const again = (
      await http()
        .put(`/learn/assignments/${assignmentId}/submission`)
        .set(bearer(t))
        .send({ text: 'رسمت المدار بالألوان', fileIds: [pdf.id] })
        .expect(200)
    ).body;
    expect(again.submission.text).toBe('رسمت المدار بالألوان');
    await http()
      .get(`/learn/submission-files/${pdf.id}`)
      .set(bearer(t))
      .expect(200)
      .expect('content-type', 'application/pdf');

    // someone else's file cannot be attached or read
    const other = { id: randomUUID(), parent: randomUUID() };
    const otherToken = await tokenFor({
      roles: ['CHILD'],
      scope: 'child',
      sub: other.id,
      pid: other.parent,
    });
    await http().get(`/learn/submission-files/${pdf.id}`).set(bearer(otherToken)).expect(404);
    await http().get(`/learn/assignments/${assignmentId}`).set(bearer(otherToken)).expect(404);

    // the trainer reviews
    const subs = (
      await http()
        .get(`/admin/catalog/assignments/${assignmentId}/submissions`)
        .set(bearer(await trainer()))
        .expect(200)
    ).body;
    expect(subs[0]).toMatchObject({ childName: 'ليان', status: 'SUBMITTED' });
    await http()
      .get(`/admin/catalog/submission-files/${pdf.id}`)
      .set(bearer(await trainer()))
      .expect(200);
    await http()
      .post(`/admin/catalog/submissions/${subs[0].id}/review`)
      .set(bearer(await trainer()))
      .send({ score: 11, feedback: '' })
      .expect(400);
    await http()
      .post(`/admin/catalog/submissions/${subs[0].id}/review`)
      .set(bearer(await trainer()))
      .send({ score: 9, feedback: 'رسمة رائعة!' })
      .expect(200);

    const mine = (await http().get(`/learn/assignments/${assignmentId}`).set(bearer(t)).expect(200))
      .body;
    expect(mine.submission).toMatchObject({
      status: 'REVIEWED',
      score: 9,
      feedback: 'رسمة رائعة!',
    });
    await http()
      .put(`/learn/assignments/${assignmentId}/submission`)
      .set(bearer(t))
      .send({ text: 'تعديل', fileIds: [] })
      .expect(409);

    // work is kept: the assignment cannot be deleted, and its maximum cannot drop under a given score
    await http()
      .delete(`/admin/catalog/assignments/${assignmentId}`)
      .set(bearer(admin))
      .expect(409);
    await http()
      .put(`/admin/catalog/assignments/${assignmentId}`)
      .set(bearer(admin))
      .send({ title: L('ارسم مدار الأرض'), maxScore: 5, published: true })
      .expect(409);
  });

  it('unpublished assignments stay hidden from children', async () => {
    const draft = (
      await http()
        .post(`/admin/catalog/cohorts/${cohortId}/assignments`)
        .set(bearer(admin))
        .send({ title: L('مسودة') })
        .expect(201)
    ).body;
    const t = await kidToken();
    await http().get(`/learn/assignments/${draft.id}`).set(bearer(t)).expect(404);
    await http().delete(`/admin/catalog/assignments/${draft.id}`).set(bearer(admin)).expect(204);
  });
});
