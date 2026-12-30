import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { adminToken, bootApp, tokenFor } from './helpers';

let app: INestApplication;
let admin: string;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

const programBody = (over: Record<string, unknown> = {}) => ({
  slug: `test-program-${Math.random().toString(36).slice(2, 8)}`,
  field: 'ROBOTICS',
  level: 'BEGINNER',
  ageMin: 7,
  ageMax: 9,
  name: { ar: 'برنامج اختبار', en: 'Test program' },
  summary: { ar: 'ملخص', en: 'Summary' },
  published: true,
  ...over,
});

const courseBody = (programId: string, over: Record<string, unknown> = {}) => ({
  slug: `test-course-${Math.random().toString(36).slice(2, 8)}`,
  programId,
  level: 'BEGINNER',
  ageMin: 7,
  ageMax: 9,
  name: { ar: 'أساسيات بناء وبرمجة الروبوت', en: 'Robot building and coding basics' },
  summary: { ar: 'دورة عملية', en: 'A hands-on course' },
  objectives: [{ ar: 'يبني روبوتًا', en: 'Builds a robot' }],
  sessionsCount: 8,
  sessionMinutes: 90,
  durationWeeks: 4,
  deliveryMode: 'IN_PERSON',
  priceHalalas: 45000,
  published: true,
  ...over,
});

beforeAll(async () => {
  app = await bootApp();
  admin = await adminToken();
});
afterAll(() => app.close());

describe('seeded programs (client brochure)', () => {
  it('lists the 17 published schools, featured first', async () => {
    const res = await http().get('/catalog/programs').expect(200);
    expect(res.body).toHaveLength(17);
    expect(res.body[0]).toMatchObject({
      slug: 'ai-school',
      featured: true,
      ageMin: 6,
      ageMax: 16,
      isNew: true,
    });
    expect(res.body.slice(0, 6).every((p: { featured: boolean }) => p.featured)).toBe(true);
  });

  it('shows a program with its four-stage path, projects and tools', async () => {
    const res = await http().get('/catalog/programs/smart-robotics-school').expect(200);
    expect(res.body.name.ar).toBe('مدرسة الروبوتات الذكية');
    expect(res.body.pathway.map((s: { title: { en: string } }) => s.title.en)).toEqual([
      'Explorer',
      'Builder',
      'Engineer',
      'Innovator',
    ]);
    expect(res.body.tools).toContain('Arduino');
    expect(res.body.courses).toEqual([]);
  });
});

describe('filters, search and sort', () => {
  it('filters by field, level and overlapping age band', async () => {
    const robotics = (await http().get('/catalog/programs?field=ROBOTICS').expect(200)).body;
    expect(robotics.length).toBeGreaterThanOrEqual(3);
    expect(robotics.every((p: { field: string }) => p.field === 'ROBOTICS')).toBe(true);

    // seeded programs are 6–16: the 4–6 band overlaps at 6, nothing is 3–5
    expect((await http().get('/catalog/programs?age=4-6').expect(200)).body).toHaveLength(17);
    expect((await http().get('/catalog/programs?age=3-5').expect(200)).body).toHaveLength(0);
    expect((await http().get('/catalog/programs?level=ADVANCED').expect(200)).body).toHaveLength(0);
  });

  it('searches Arabic and English names and sorts by name', async () => {
    const ar = (
      await http()
        .get(`/catalog/programs?q=${encodeURIComponent('الفضاء')}`)
        .expect(200)
    ).body;
    expect(ar.map((p: { slug: string }) => p.slug)).toEqual(['space-ai-school']);
    const en = (await http().get('/catalog/programs?q=drone').expect(200)).body;
    expect(en.map((p: { slug: string }) => p.slug)).toEqual(['drone-engineering-school']);
    const byName = (await http().get('/catalog/programs?sort=name&lang=en').expect(200)).body;
    const names = byName.map((p: { name: { en: string } }) => p.name.en);
    expect(names).toEqual([...names].sort((a: string, b: string) => a.localeCompare(b)));
  });

  it('ignores junk filter values instead of failing', async () => {
    await http().get('/catalog/programs?field=HACK&level=x&age=abc&sort=evil').expect(200);
  });
});

describe('admin catalog', () => {
  it('needs catalog.manage', async () => {
    const trainer = await tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'] });
    await http().get('/admin/catalog/programs').set(bearer(trainer)).expect(403);
    await http().post('/admin/catalog/programs').send(programBody()).expect(401);
  });

  it('creates a program and a course; the public sees them only when published', async () => {
    const program = (
      await http()
        .post('/admin/catalog/programs')
        .set(bearer(admin))
        .send(programBody())
        .expect(201)
    ).body;
    const course = (
      await http()
        .post('/admin/catalog/courses')
        .set(bearer(admin))
        .send(courseBody(program.id, { published: false }))
        .expect(201)
    ).body;
    expect(course.priceHalalas).toBe(45000);

    await http().get(`/catalog/courses/${course.slug}`).expect(404);
    const pub = { ...courseBody(program.id), slug: course.slug, published: true };
    await http()
      .put(`/admin/catalog/courses/${course.id}`)
      .set(bearer(admin))
      .send(pub)
      .expect(200);
    const shown = (await http().get(`/catalog/courses/${course.slug}`).expect(200)).body;
    expect(shown).toMatchObject({
      sessionsCount: 8,
      deliveryMode: 'IN_PERSON',
      program: { slug: program.slug },
    });

    const withCourses = (await http().get(`/catalog/programs/${program.slug}`).expect(200)).body;
    expect(withCourses.courses.map((c: { slug: string }) => c.slug)).toEqual([course.slug]);

    // course filters
    const byMode = (await http().get('/catalog/courses?mode=IN_PERSON').expect(200)).body;
    expect(byMode.map((c: { slug: string }) => c.slug)).toContain(course.slug);
    expect(
      (await http().get('/catalog/courses?mode=ONLINE').expect(200)).body.map(
        (c: { slug: string }) => c.slug,
      ),
    ).not.toContain(course.slug);

    // a program with courses cannot be deleted
    await http().delete(`/admin/catalog/programs/${program.id}`).set(bearer(admin)).expect(409);
    await http().delete(`/admin/catalog/courses/${course.id}`).set(bearer(admin)).expect(204);
    await http().delete(`/admin/catalog/programs/${program.id}`).set(bearer(admin)).expect(204);
  });

  it('hides courses of an unpublished program', async () => {
    const program = (
      await http()
        .post('/admin/catalog/programs')
        .set(bearer(admin))
        .send(programBody({ published: false }))
        .expect(201)
    ).body;
    const course = (
      await http()
        .post('/admin/catalog/courses')
        .set(bearer(admin))
        .send(courseBody(program.id))
        .expect(201)
    ).body;
    await http().get(`/catalog/courses/${course.slug}`).expect(404);
    expect(
      (await http().get('/catalog/courses').expect(200)).body.map((c: { slug: string }) => c.slug),
    ).not.toContain(course.slug);
  });

  it('validates strictly', async () => {
    const post = (body: object) =>
      http().post('/admin/catalog/programs').set(bearer(admin)).send(body);
    await post(programBody({ slug: 'Not A Slug' })).expect(400);
    await post(programBody({ ageMin: 10, ageMax: 7 })).expect(400);
    await post(programBody({ ageMin: 1 })).expect(400);
    await post(programBody({ name: { ar: '', en: 'English only' } })).expect(400);
    await post(programBody({ field: 'MAGIC' })).expect(400);
    await post(programBody({ extra: true })).expect(400);
    await post(programBody({ imageId: '00000000-0000-4000-8000-000000000000' })).expect(400);
    await post(programBody({ slug: 'ai-school' })).expect(409);

    const p = (await post(programBody()).expect(201)).body;
    const c = (url: string, body: object) => http().post(url).set(bearer(admin)).send(body);
    await c('/admin/catalog/courses', courseBody(p.id, { priceHalalas: 450.5 })).expect(400); // halalas are integers
    await c('/admin/catalog/courses', courseBody(p.id, { priceHalalas: -1 })).expect(400);
    await c('/admin/catalog/courses', courseBody(p.id, { sessionsCount: 0 })).expect(400);
    await c('/admin/catalog/courses', courseBody(p.id, { deliveryMode: 'TELEPATHY' })).expect(400);
    await c('/admin/catalog/courses', courseBody('00000000-0000-4000-8000-000000000000')).expect(
      400,
    );
  });

  it('unknown slugs are 404, also for odd characters', async () => {
    await http().get('/catalog/programs/no-such-program').expect(404);
    await http().get('/catalog/programs/..%2F..%2Fadmin').expect(404);
    await http().get('/catalog/courses/UPPER').expect(404);
  });
});
