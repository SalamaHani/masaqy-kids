import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common';
import { adminToken, bootApp, fakeChild, fakeIdentity, setConsents, tokenFor } from './helpers';

let app: INestApplication;
let admin: string;
let prisma: PrismaService;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const rnd = () => Math.random().toString(36).slice(2, 8);
const inDays = (d: number) => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);
const L = (ar: string, en = ar) => ({ ar, en });

const trainerId = randomUUID();
const trainer = (sub = trainerId) =>
  tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'], sub });
const reem = { id: randomUUID(), parent: randomUUID() };
const fahad = { id: randomUUID(), parent: randomUUID() };
const parentOf = (k: { parent: string }) => tokenFor({ roles: ['PARENT'], sub: k.parent });
const childOf = (k: { id: string; parent: string }) =>
  tokenFor({ roles: ['CHILD'], scope: 'child', sub: k.id, pid: k.parent });

/** a small JPEG whose EXIF block carries a GPS position */
function jpegWithGps(): Buffer {
  const seg = (marker: number, payload: string) => {
    const p = Buffer.from(payload, 'latin1');
    const head = Buffer.from([0xff, marker, 0, 0]);
    head.writeUInt16BE(p.length + 2, 2);
    return Buffer.concat([head, p]);
  };
  return Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    seg(0xe0, 'JFIF\0\x01\x01\0\0\x01\0\x01\0\0'),
    seg(0xe1, 'Exif\0\0GPS 24.7136N 46.6753E home'),
    Buffer.from([0xff, 0xda, 0x00, 0x04, 0x01, 0x02, 0x11, 0x22, 0x33, 0xff, 0xd9]),
  ]);
}

let cohortId: string;
const enrollment: Record<string, string> = {};

beforeAll(async () => {
  app = await bootApp();
  prisma = app.get(PrismaService);
  admin = await adminToken();
  fakeChild(reem.id, reem.parent, 'ريم', {}, 'ريم خالد العتيبي');
  fakeChild(fahad.id, fahad.parent, 'فهد');

  const program = (await http().get('/catalog/programs/smart-robotics-school').expect(200)).body;
  const course = (
    await http()
      .post('/admin/catalog/courses')
      .set(bearer(admin))
      .send({
        slug: `cert-course-${rnd()}`,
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
  const lessons: string[] = [];
  for (const t of ['ما الروبوت؟', 'الحساسات']) {
    lessons.push(
      (
        await http()
          .post(`/admin/catalog/modules/${moduleId}/lessons`)
          .set(bearer(admin))
          .send({ type: 'TEXT', title: L(t), body: L('نص'), published: true })
          .expect(201)
      ).body.id,
    );
  }
  cohortId = (
    await http()
      .post('/admin/catalog/cohorts')
      .set(bearer(admin))
      .send({
        courseId: course.id,
        capacity: 5,
        trainerId,
        trainerName: 'أ. خالد',
        schedule: { startsOn: inDays(3), weekdays: [0], startTime: '16:00', count: 3, minutes: 60 },
      })
      .expect(201)
  ).body.id;
  for (const [k, name] of [
    [reem, 'ريم'],
    [fahad, 'فهد'],
  ] as const) {
    enrollment[name] = (
      await http()
        .post(`/admin/catalog/cohorts/${cohortId}/enrollments`)
        .set(bearer(admin))
        .send({ childId: k.id, parentId: k.parent, childName: name })
        .expect(201)
    ).body.id;
  }
  // Reem finished both lessons, Fahad one
  await prisma.lessonProgress.createMany({
    data: [
      {
        enrollmentId: enrollment['ريم']!,
        lessonId: lessons[0]!,
        status: 'COMPLETED',
        completedAt: new Date(),
      },
      {
        enrollmentId: enrollment['ريم']!,
        lessonId: lessons[1]!,
        status: 'COMPLETED',
        completedAt: new Date(),
      },
      {
        enrollmentId: enrollment['فهد']!,
        lessonId: lessons[0]!,
        status: 'COMPLETED',
        completedAt: new Date(),
      },
    ],
  });
});
afterAll(() => app.close());

describe('certificates', () => {
  let certId: string;
  let code: string;

  it('the trainer issues them to children who finished every lesson, with the parent-chosen name', async () => {
    await http()
      .post(`/teach/cohorts/${cohortId}/certificates`)
      .set(bearer(await trainer(randomUUID())))
      .send({ enrollmentIds: [enrollment['ريم']] })
      .expect(403);

    const res = (
      await http()
        .post(`/teach/cohorts/${cohortId}/certificates`)
        .set(bearer(await trainer()))
        .send({ enrollmentIds: [enrollment['ريم'], enrollment['فهد']] })
        .expect(200)
    ).body;
    expect(res.issued).toHaveLength(1);
    expect(res.issued[0]).toMatchObject({
      childName: 'ريم خالد العتيبي',
      courseName: { en: 'Little robots' },
      hours: 3,
      revoked: false,
    });
    expect(res.issued[0].code).toMatch(/^MK-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
    expect(res.skipped).toEqual([{ enrollmentId: enrollment['فهد'], reason: 'NOT_ELIGIBLE' }]);
    certId = res.issued[0].id;
    code = res.issued[0].code;

    const again = (
      await http()
        .post(`/teach/cohorts/${cohortId}/certificates`)
        .set(bearer(await trainer()))
        .send({ enrollmentIds: [enrollment['ريم']] })
        .expect(200)
    ).body;
    expect(again.skipped).toEqual([{ enrollmentId: enrollment['ريم'], reason: 'ALREADY_ISSUED' }]);
    expect((await prisma.enrollment.findUnique({ where: { id: enrollment['ريم'] } }))!.status).toBe(
      'COMPLETED',
    );

    const report = (
      await http()
        .get(`/teach/cohorts/${cohortId}/report`)
        .set(bearer(await trainer()))
        .expect(200)
    ).body;
    const rows = Object.fromEntries(
      report.students.map((s: { childName: string }) => [s.childName, s]),
    );
    expect(rows['ريم']).toMatchObject({ eligible: true, certificate: { code, revoked: false } });
    expect(rows['فهد']).toMatchObject({ eligible: false, certificate: null });
  });

  it('the parent, the child and the trainer can download the PDF; nobody else', async () => {
    const parentList = (
      await http()
        .get('/family/certificates')
        .set(bearer(await parentOf(reem)))
        .expect(200)
    ).body;
    expect(parentList.map((c: { id: string }) => c.id)).toEqual([certId]);
    for (const [path, token] of [
      [`/family/certificates/${certId}/pdf`, await parentOf(reem)],
      [`/learn/certificates/${certId}/pdf`, await childOf(reem)],
      [`/teach/certificates/${certId}/pdf`, await trainer()],
    ] as const) {
      const res = await http().get(path).set(bearer(token)).buffer(true).expect(200);
      expect(res.headers['content-type']).toBe('application/pdf');
      expect(Buffer.from(res.body).subarray(0, 5).toString()).toBe('%PDF-');
    }
    await http()
      .get(`/family/certificates/${certId}/pdf`)
      .set(bearer(await parentOf(fahad)))
      .expect(404);
    await http()
      .get(`/learn/certificates/${certId}/pdf`)
      .set(bearer(await childOf(fahad)))
      .expect(404);
    await http()
      .get(`/teach/certificates/${certId}/pdf`)
      .set(bearer(await trainer(randomUUID())))
      .expect(403);
    // the wrong kind of token never reaches the other side
    await http()
      .get('/family/certificates')
      .set(bearer(await childOf(reem)))
      .expect(403);
    await http()
      .get('/learn/certificates')
      .set(bearer(await parentOf(reem)))
      .expect(403);
  });

  it('anyone can verify a code; the name is masked unless they check the right one', async () => {
    const v = (await http().get(`/catalog/certificates/${code}`).expect(200)).body;
    expect(v).toMatchObject({ code, valid: true, courseName: { ar: 'روبوتات صغيرة' }, hours: 3 });
    expect(v.maskedName).toMatch(/^ر•+ خ•+ ا•+$/);
    expect(JSON.stringify(v)).not.toContain('ريم');
    expect(v.nameMatches).toBeUndefined();

    const ok = (
      await http()
        .get(`/catalog/certificates/${code.toLowerCase()}`)
        .query({ name: 'رِيم خالد العتيبى' })
        .expect(200)
    ).body;
    expect(ok.nameMatches).toBe(true);
    const no = (
      await http().get(`/catalog/certificates/${code}`).query({ name: 'سارة' }).expect(200)
    ).body;
    expect(no.nameMatches).toBe(false);
    await http().get('/catalog/certificates/MK-0000-0000').expect(404);
    await http().get('/catalog/certificates/MK-ZZZZ-ZZZZ').expect(404);
  });

  it('an admin revokes a certificate: verification says so and the PDF is gone', async () => {
    await http()
      .post(`/admin/catalog/certificates/${certId}/revoke`)
      .set(bearer(await trainer()))
      .send({ reason: 'issued by mistake' })
      .expect(403);
    await http()
      .post(`/admin/catalog/certificates/${certId}/revoke`)
      .set(bearer(admin))
      .send({ reason: '' })
      .expect(400);
    await http()
      .post(`/admin/catalog/certificates/${certId}/revoke`)
      .set(bearer(admin))
      .send({ reason: 'issued by mistake' })
      .expect(200);
    expect((await http().get(`/catalog/certificates/${code}`).expect(200)).body.valid).toBe(false);
    await http()
      .get(`/family/certificates/${certId}/pdf`)
      .set(bearer(await parentOf(reem)))
      .expect(410);
    expect(
      (
        await http()
          .get('/learn/certificates')
          .set(bearer(await childOf(reem)))
          .expect(200)
      ).body,
    ).toEqual([]);
    const list = (
      await http().get('/admin/catalog/certificates').query({ code }).set(bearer(admin)).expect(200)
    ).body;
    expect(list[0]).toMatchObject({ code, revoked: true, revokeReason: 'issued by mistake' });
  });

  it('if identity is down, nothing is issued', async () => {
    await prisma.lessonProgress.createMany({
      data: (
        await prisma.lesson.findMany({
          where: { module: { course: { cohorts: { some: { id: cohortId } } } } },
          select: { id: true },
        })
      ).map((l) => ({
        enrollmentId: enrollment['فهد']!,
        lessonId: l.id,
        status: 'COMPLETED' as const,
        completedAt: new Date(),
      })),
      skipDuplicates: true,
    });
    fakeIdentity.down = true;
    try {
      await http()
        .post(`/teach/cohorts/${cohortId}/certificates`)
        .set(bearer(await trainer()))
        .send({ enrollmentIds: [enrollment['فهد']] })
        .expect(503);
    } finally {
      fakeIdentity.down = false;
    }
    expect(await prisma.certificate.count({ where: { enrollmentId: enrollment['فهد'] } })).toBe(0);
  });
});

describe('projects gallery', () => {
  let projectId: string;
  let imageId: string;

  it('a child uploads a photo (its GPS data is removed) and submits a project', async () => {
    const kid = await childOf(reem);
    const up = (
      await http()
        .post('/learn/project-images')
        .set(bearer(kid))
        .attach('file', jpegWithGps(), 'lamp.jpg')
        .expect(201)
    ).body;
    imageId = up.id;
    const stored = await http()
      .get(`/learn/project-images/${imageId}`)
      .set(bearer(kid))
      .buffer(true)
      .expect(200);
    expect(Buffer.from(stored.body).toString('latin1')).not.toContain('GPS');

    await http()
      .post('/learn/project-images')
      .set(bearer(kid))
      .attach('file', Buffer.from('%PDF-1.4 not a photo....'), 'x.pdf')
      .expect(400);
    // someone else's photo cannot be used
    await http()
      .post('/learn/projects')
      .set(bearer(await childOf(fahad)))
      .send({ category: 'INVENTIONS', title: 'سرقة', imageIds: [imageId] })
      .expect(400);

    const p = (
      await http()
        .post('/learn/projects')
        .set(bearer(kid))
        .send({
          category: 'INVENTIONS',
          title: 'مصباح نورة الذكي',
          description: 'مصباح يضيء عندما يمر أحد في الممر.',
          showName: true,
          imageIds: [imageId],
        })
        .expect(201)
    ).body;
    projectId = p.id;
    expect(p).toMatchObject({
      status: 'SUBMITTED',
      childName: 'ريم',
      publiclyVisible: false,
      hiddenReason: 'NOT_APPROVED',
    });
    expect(
      (await http().get('/catalog/projects').expect(200)).body.find(
        (x: { id: string }) => x.id === projectId,
      ),
    ).toBeUndefined();
  });

  it('staff approve only what the parent allowed', async () => {
    await http()
      .post(`/admin/catalog/gallery/${projectId}/review`)
      .set(bearer(await trainer()))
      .send({ decision: 'APPROVE', showsChild: false })
      .expect(403);
    const noWork = await http()
      .post(`/admin/catalog/gallery/${projectId}/review`)
      .set(bearer(admin))
      .send({ decision: 'APPROVE', showsChild: false })
      .expect(409);
    expect(JSON.stringify(noWork.body)).toContain('NO_WORK_CONSENT');

    setConsents(reem.id, { PUBLISH_WORK: true });
    const noImage = await http()
      .post(`/admin/catalog/gallery/${projectId}/review`)
      .set(bearer(admin))
      .send({ decision: 'APPROVE', showsChild: true })
      .expect(409);
    expect(JSON.stringify(noImage.body)).toContain('NO_IMAGE_CONSENT');

    const ok = (
      await http()
        .post(`/admin/catalog/gallery/${projectId}/review`)
        .set(bearer(admin))
        .send({ decision: 'APPROVE', showsChild: false })
        .expect(200)
    ).body;
    expect(ok).toMatchObject({ status: 'APPROVED', publiclyVisible: true, nameShown: false });
  });

  it('the public sees it; the first name only with the name consent', async () => {
    let card = (
      await http().get('/catalog/projects').query({ category: 'INVENTIONS' }).expect(200)
    ).body.find((x: { id: string }) => x.id === projectId);
    expect(card).toMatchObject({
      title: 'مصباح نورة الذكي',
      childName: null,
      images: [{ id: imageId }],
    });
    expect(JSON.stringify(card)).not.toContain(reem.id);
    expect(JSON.stringify(card)).not.toContain(reem.parent);
    expect(
      (await http().get('/catalog/projects').query({ category: 'SCIENCE' }).expect(200)).body.find(
        (x: { id: string }) => x.id === projectId,
      ),
    ).toBeUndefined();

    setConsents(reem.id, { PUBLISH_NAME: true });
    card = (await http().get(`/catalog/projects/${projectId}`).expect(200)).body;
    expect(card.childName).toBe('ريم');
    const img = await http()
      .get(`/catalog/projects/${projectId}/images/${imageId}`)
      .buffer(true)
      .expect(200);
    expect(img.headers['cache-control']).toContain('no-store');
  });

  it('withdrawing consent hides it at once; an identity outage hides the gallery', async () => {
    setConsents(reem.id, { PUBLISH_WORK: false });
    expect(
      (await http().get('/catalog/projects').expect(200)).body.find(
        (x: { id: string }) => x.id === projectId,
      ),
    ).toBeUndefined();
    await http().get(`/catalog/projects/${projectId}`).expect(404);
    await http().get(`/catalog/projects/${projectId}/images/${imageId}`).expect(404);
    const mine = (
      await http()
        .get('/family/projects')
        .set(bearer(await parentOf(reem)))
        .expect(200)
    ).body;
    expect(mine[0]).toMatchObject({
      id: projectId,
      status: 'APPROVED',
      publiclyVisible: false,
      hiddenReason: 'NO_WORK_CONSENT',
    });

    setConsents(reem.id, { PUBLISH_WORK: true });
    fakeIdentity.down = true;
    try {
      await http().get('/catalog/projects').expect(503);
      await http().get(`/catalog/projects/${projectId}`).expect(503);
    } finally {
      fakeIdentity.down = false;
    }
  });

  it('a parent withdraws the project for good: off the gallery, photos deleted', async () => {
    await http()
      .delete(`/family/projects/${projectId}`)
      .set(bearer(await parentOf(fahad)))
      .expect(404);
    await http()
      .delete(`/family/projects/${projectId}`)
      .set(bearer(await parentOf(reem)))
      .expect(200);
    await http().get(`/catalog/projects/${projectId}`).expect(404);
    await http()
      .get(`/learn/project-images/${imageId}`)
      .set(bearer(await childOf(reem)))
      .expect(404);
    expect(
      (
        await http()
          .get('/learn/projects')
          .set(bearer(await childOf(reem)))
          .expect(200)
      ).body,
    ).toEqual([]);
    await http()
      .post(`/admin/catalog/gallery/${projectId}/review`)
      .set(bearer(admin))
      .send({ decision: 'APPROVE', showsChild: false })
      .expect(409);
  });
});
