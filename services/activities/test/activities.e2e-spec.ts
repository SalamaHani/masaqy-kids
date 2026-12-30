import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ARTWORKS_PER_CHILD } from '@masaqy/contracts';
import { PrismaService } from '../src/common';
import {
  adminToken,
  bootApp,
  childToken,
  FakePeers,
  MemoryStorage,
  PNG,
  tokenFor,
} from './helpers';

let app: INestApplication;
let prisma: PrismaService;
const storage = new MemoryStorage();
const peers = new FakePeers();
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

const parentId = randomUUID();
let childId: string;
let kid: string;

const coloringState = JSON.stringify({
  v: 1,
  fills: { '0': '#ff8800', '2': '#2266ff' },
  strokes: [{ c: '#00aa55', w: 12, p: [10, 10, 20, 25, 40, 30] }],
});
const studioState = JSON.stringify({
  v: 1,
  bg: '#fff8e7',
  items: [
    { k: 'stroke', c: '#7e2a86', w: 8, p: [1, 2, 3, 4] },
    { k: 'shape', shape: 'star', x: 100, y: 100, s: 60, c: '#ffcc00' },
    { k: 'sticker', sticker: 'rocket', x: 200, y: 150, s: 80 },
  ],
});

async function freeTemplate(): Promise<{ id: string; slug: string }> {
  const t = await prisma.coloringTemplate.findFirstOrThrow({
    where: { isFree: true, published: true },
    include: { category: true },
  });
  return { id: t.id, slug: t.category.slug };
}

const save = (token: string, fields: Record<string, string>, file: Buffer = PNG) => {
  const r = http().post('/play/artworks').set(bearer(token)).attach('file', file, 'art.png');
  for (const [k, v] of Object.entries(fields)) void r.field(k, v);
  return r;
};

beforeAll(async () => {
  app = await bootApp(storage, peers);
  prisma = app.get(PrismaService);
  childId = peers.addChild(parentId, 8);
  kid = await childToken(childId, parentId);
});
afterAll(() => app.close());

describe('Smart Center', () => {
  it('lists every registered activity with the child’s own use, age fit and novelty', async () => {
    const home = (await http().get('/play/center').set(bearer(kid)).expect(200)).body;
    expect(home.age).toBe(8);
    const coloring = home.activities.find((a: { slug: string }) => a.slug === 'smart-coloring');
    expect(coloring).toMatchObject({
      forMyAge: true,
      isNew: true,
      usage: { sessions: 0, inProgress: false },
    });
    const robotics = home.activities.find((a: { slug: string }) => a.slug === 'virtual-robotics');
    expect(robotics.forMyAge).toBe(true);
    expect(robotics.isNew).toBe(true);
    const old = await childToken(peers.addChild(parentId, 15), parentId);
    const teen = (await http().get('/play/center').set(bearer(old)).expect(200)).body;
    expect(
      teen.activities.find((a: { slug: string }) => a.slug === 'smart-coloring').forMyAge,
    ).toBe(false);
  });

  it('sessions: only known activities, duration capped by the clock, completion sticks', async () => {
    await http().post('/play/sessions').set(bearer(kid)).send({ activity: 'nope' }).expect(404);
    const { id } = (
      await http()
        .post('/play/sessions')
        .set(bearer(kid))
        .send({ activity: 'smart-coloring' })
        .expect(201)
    ).body;
    // a browser claiming an hour right after starting gets only the real elapsed time
    await http()
      .post(`/play/sessions/${id}/finish`)
      .set(bearer(kid))
      .send({ durationSec: 3600 })
      .expect(200);
    let s = await prisma.activitySession.findUniqueOrThrow({ where: { id } });
    expect(s.durationSec).toBeLessThan(15);
    await prisma.activitySession.update({
      where: { id },
      data: { startedAt: new Date(Date.now() - 600_000) },
    });
    await http()
      .post(`/play/sessions/${id}/finish`)
      .set(bearer(kid))
      .send({ durationSec: 300, completed: true })
      .expect(200);
    await http()
      .post(`/play/sessions/${id}/finish`)
      .set(bearer(kid))
      .send({ durationSec: 100 })
      .expect(200);
    s = await prisma.activitySession.findUniqueOrThrow({ where: { id } });
    expect(s).toMatchObject({ durationSec: 300, completed: true });

    // another child cannot touch it; an unfinished one shows as "in progress"
    const other = await childToken(peers.addChild(parentId), parentId);
    await http()
      .post(`/play/sessions/${id}/finish`)
      .set(bearer(other))
      .send({ durationSec: 1 })
      .expect(404);
    await http()
      .post('/play/sessions')
      .set(bearer(kid))
      .send({ activity: 'creativity-studio' })
      .expect(201);
    const home = (await http().get('/play/center').set(bearer(kid)).expect(200)).body;
    const by = (slug: string) =>
      home.activities.find((a: { slug: string }) => a.slug === slug).usage;
    expect(by('smart-coloring')).toMatchObject({
      sessions: 1,
      minutes: 5,
      completed: 1,
      inProgress: false,
    });
    expect(by('creativity-studio')).toMatchObject({ sessions: 1, inProgress: true });
    expect(home.popular).toContain('smart-coloring');
  });

  it('adult tokens cannot use child routes', async () => {
    await http()
      .get('/play/center')
      .set(bearer(await tokenFor()))
      .expect(403);
    await http().get('/play/center').expect(401);
  });
});

describe('coloring', () => {
  it('shows the seeded categories and drawings; members-only ones are locked for non-members', async () => {
    const cats = (await http().get('/play/coloring/categories').set(bearer(kid)).expect(200)).body;
    expect(cats.map((c: { slug: string }) => c.slug)).toEqual(
      expect.arrayContaining([
        'animals',
        'vehicles',
        'space',
        'robots',
        'nature',
        'shapes',
        'professions',
        'science',
      ]),
    );
    const science = (
      await http().get('/play/coloring/categories/science').set(bearer(kid)).expect(200)
    ).body;
    const atom = science.templates.find(
      (t: { title: { en: string } }) => t.title.en === 'The atom',
    );
    expect(atom).toMatchObject({ isFree: false, locked: true });
    expect(atom.art.regions.length).toBeGreaterThan(0);
    const err = (
      await http().get(`/play/coloring/templates/${atom.id}`).set(bearer(kid)).expect(403)
    ).body;
    expect(JSON.stringify(err)).toContain('MEMBERS_ONLY');

    peers.members.add(childId);
    await http().get(`/play/coloring/templates/${atom.id}`).set(bearer(kid)).expect(200);
    const again = (
      await http().get('/play/coloring/categories/science').set(bearer(kid)).expect(200)
    ).body;
    expect(again.templates.every((t: { locked: boolean }) => !t.locked)).toBe(true);
    peers.members.delete(childId);
  });

  it('staff upload an SVG (made safe), publish it, and the children see it', async () => {
    const admin = await adminToken();
    const trainer = await tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'] });
    const cats = (
      await http().get('/admin/activities/coloring/categories').set(bearer(admin)).expect(200)
    ).body;
    const animals = cats.find((c: { slug: string }) => c.slug === 'animals');
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><script>alert(1)</script><circle cx="100" cy="100" r="60"/><path fill="none" d="M70 120 Q100 140 130 120"/></svg>',
    );
    const upload = (token: string) =>
      http()
        .post('/admin/activities/coloring/templates')
        .set(bearer(token))
        .attach('file', svg, 'sun.svg')
        .field('categoryId', animals.id)
        .field('titleAr', 'وجه مبتسم')
        .field('titleEn', 'Smiley')
        .field('ageMin', '4')
        .field('ageMax', '6');
    await upload(trainer).expect(403);
    const created = (await upload(admin).expect(201)).body;
    expect(created.skipped).toBe(1);
    expect(created.template).toMatchObject({ published: false, isFree: true });
    expect(JSON.stringify(created.template.art)).not.toContain('script');

    const list = async () =>
      (
        await http().get('/play/coloring/categories/animals').set(bearer(kid)).expect(200)
      ).body.templates.map((t: { id: string }) => t.id);
    expect(await list()).not.toContain(created.template.id);
    await http()
      .patch(`/admin/activities/coloring/templates/${created.template.id}`)
      .set(bearer(admin))
      .send({ published: true, ageMin: 9, ageMax: 5 })
      .expect(400);
    await http()
      .patch(`/admin/activities/coloring/templates/${created.template.id}`)
      .set(bearer(admin))
      .send({ published: true })
      .expect(200);
    expect(await list()).toContain(created.template.id);

    await http()
      .post('/admin/activities/coloring/templates')
      .set(bearer(admin))
      .attach('file', Buffer.from('<html/>'), 'x.svg')
      .field('categoryId', animals.id)
      .field('titleAr', 'x')
      .field('titleEn', 'x')
      .field('ageMin', '4')
      .field('ageMax', '6')
      .expect(400);

    await http()
      .delete(`/admin/activities/coloring/templates/${created.template.id}`)
      .set(bearer(admin))
      .expect(204);
    expect(await list()).not.toContain(created.template.id);
    expect(await prisma.auditLog.count({ where: { targetId: created.template.id } })).toBe(3);
  });
});

describe('artwork', () => {
  it('saves, reopens, saves again and deletes; only PNGs and valid states', async () => {
    const t = await freeTemplate();
    await save(
      kid,
      { kind: 'COLORING', title: 'قطتي', templateId: t.id, state: coloringState },
      Buffer.from('GIF89a…'),
    ).expect(400);
    await save(kid, {
      kind: 'COLORING',
      title: 'قطتي',
      templateId: t.id,
      state: '{"v":1,"fills":{"x":"red"},"strokes":[]}',
    }).expect(400);
    await save(kid, { kind: 'COLORING', title: 'قطتي', state: coloringState }).expect(400);
    await save(kid, { kind: 'STUDIO', title: 'x', templateId: t.id, state: studioState }).expect(
      400,
    );

    const art = (
      await save(kid, {
        kind: 'COLORING',
        title: 'قطتي',
        templateId: t.id,
        state: coloringState,
      }).expect(201)
    ).body;
    expect(art).toMatchObject({ kind: 'COLORING', title: 'قطتي', templateId: t.id });
    const detail = (await http().get(`/play/artworks/${art.id}`).set(bearer(kid)).expect(200)).body;
    expect(detail.state).toEqual(JSON.parse(coloringState));
    const img = await http().get(`/play/artworks/${art.id}/image`).set(bearer(kid)).expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(Buffer.compare(img.body as Buffer, PNG)).toBe(0);

    const before = [...storage.files.keys()];
    await http()
      .put(`/play/artworks/${art.id}`)
      .set(bearer(kid))
      .attach('file', PNG, 'art.png')
      .field('state', JSON.stringify({ v: 1, fills: { '1': '#123456' }, strokes: [] }))
      .expect(200);
    expect([...storage.files.keys()].filter((k) => k.includes(art.id))).toHaveLength(1);
    expect(before.filter((k) => k.includes(art.id))[0]).not.toBe(
      [...storage.files.keys()].find((k) => k.includes(art.id)),
    );

    const studio = (
      await save(kid, { kind: 'STUDIO', title: 'صاروخي', state: studioState }).expect(201)
    ).body;
    const mine = (await http().get('/play/artworks').set(bearer(kid)).expect(200)).body;
    expect(mine.map((a: { id: string }) => a.id)).toEqual([studio.id, art.id]);

    // another child sees none of it
    const other = await childToken(peers.addChild(parentId), parentId);
    await http().get(`/play/artworks/${art.id}`).set(bearer(other)).expect(404);
    await http().delete(`/play/artworks/${art.id}`).set(bearer(other)).expect(404);

    await http().delete(`/play/artworks/${studio.id}`).set(bearer(kid)).expect(204);
    expect([...storage.files.keys()].some((k) => k.includes(studio.id))).toBe(false);
  });

  it(`keeps at most ${ARTWORKS_PER_CHILD} works per child`, async () => {
    const busyChild = peers.addChild(parentId);
    const busy = await childToken(busyChild, parentId);
    await prisma.artwork.createMany({
      data: Array.from({ length: ARTWORKS_PER_CHILD }, (_, i) => ({
        childId: busyChild,
        parentId,
        kind: 'STUDIO' as const,
        title: `w${i}`,
        fileKey: `x/${i}`,
        sizeBytes: 1,
        state: {},
      })),
    });
    const err = (
      await save(busy, { kind: 'STUDIO', title: 'one more', state: studioState }).expect(409)
    ).body;
    expect(JSON.stringify(err)).toContain('ARTWORK_LIMIT');
  });
});

describe('the parent', () => {
  it('sees their own child’s activities, minutes, skills and works, and can download them', async () => {
    const parent = await tokenFor({ sub: parentId });
    const log = (
      await http().get(`/activity-log/children/${childId}`).set(bearer(parent)).expect(200)
    ).body;
    expect(log.activities.map((a: { slug: string }) => a.slug)).toEqual(
      expect.arrayContaining(['smart-coloring', 'creativity-studio']),
    );
    expect(log.totalMinutes).toBeGreaterThanOrEqual(5);
    expect(log.skills.map((s: { skill: string }) => s.skill)).toContain('CREATIVITY');
    expect(log.artworks).toHaveLength(1);

    const res = await http()
      .get(`/activity-log/artworks/${log.artworks[0].id}/image?download=1`)
      .set(bearer(parent))
      .expect(200);
    expect(res.headers['content-disposition']).toMatch(/^attachment/);
    expect(res.headers['x-content-type-options']).toBe('nosniff');

    // another parent: nothing
    const stranger = await tokenFor();
    await http().get(`/activity-log/children/${childId}`).set(bearer(stranger)).expect(404);
    await http()
      .get(`/activity-log/artworks/${log.artworks[0].id}/image`)
      .set(bearer(stranger))
      .expect(404);
    // a child token cannot read the parent view
    await http().get(`/activity-log/children/${childId}`).set(bearer(kid)).expect(403);
  });
});
