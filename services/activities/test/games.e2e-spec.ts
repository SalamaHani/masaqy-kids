import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common';
import { adminToken, bootApp, childToken, FakePeers, MemoryStorage, tokenFor } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
const peers = new FakePeers();
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const parentId = randomUUID();
let childId: string;
let kid: string;

const result = (token: string, body: Record<string, unknown>) =>
  http().post('/play/results').set(bearer(token)).send(body);

beforeAll(async () => {
  app = await bootApp(new MemoryStorage(), peers);
  prisma = app.get(PrismaService);
  childId = peers.addChild(parentId, 8);
  kid = await childToken(childId, parentId);
});
afterAll(() => app.close());

describe('levels and results', () => {
  it('levels open in order, and the best stars and score are kept', async () => {
    await result(kid, { activity: 'maze-coding', key: '2', stars: 3, score: 10 }).expect(400);
    await result(kid, { activity: 'maze-coding', key: '11', stars: 3, score: 10 }).expect(400);
    await result(kid, { activity: 'maze-coding', key: '1', stars: 4, score: 10 }).expect(400);
    await result(kid, { activity: 'smart-coloring', key: '1', stars: 1, score: 0 }).expect(400);
    const r1 = (
      await result(kid, { activity: 'maze-coding', key: '1', stars: 2, score: 40 }).expect(200)
    ).body;
    expect(r1).toMatchObject({ key: '1', stars: 2, bestScore: 40, plays: 1 });
    // a worse replay keeps the best, but counts the play
    const r2 = (
      await result(kid, { activity: 'maze-coding', key: '1', stars: 1, score: 10 }).expect(200)
    ).body;
    expect(r2).toMatchObject({ stars: 2, bestScore: 40, plays: 2 });
    await result(kid, { activity: 'maze-coding', key: '2', stars: 3, score: 50 }).expect(200);

    const p = (await http().get('/play/progress/maze-coding').set(bearer(kid)).expect(200)).body;
    expect(p.results.map((r: { key: string }) => r.key)).toEqual(['1', '2']);
    // another child's progress is their own
    const other = await childToken(peers.addChild(parentId), parentId);
    expect(
      (await http().get('/play/progress/maze-coding').set(bearer(other)).expect(200)).body.results,
    ).toEqual([]);
  });

  it('science experiments and stories are keyed by slug and story id', async () => {
    await result(kid, { activity: 'science-lab', key: 'volcano', stars: 3, score: 1 }).expect(400);
    await result(kid, { activity: 'science-lab', key: 'magnets', stars: 3, score: 1 }).expect(200);
    await result(kid, { activity: 'smart-stories', key: randomUUID(), stars: 3, score: 2 }).expect(
      400,
    );
    const story = await prisma.story.findFirstOrThrow({ where: { slug: 'brave-little-fish' } });
    await result(kid, { activity: 'smart-stories', key: story.id, stars: 3, score: 2 }).expect(200);
  });
});

describe('stories', () => {
  it('lists published stories with the child’s result; members-only ones are locked', async () => {
    const list = (await http().get('/play/stories').set(bearer(kid)).expect(200)).body;
    expect(list.map((s: { slug: string }) => s.slug)).toEqual(
      expect.arrayContaining([
        'robot-learns-colours',
        'trip-to-the-moon',
        'brave-little-fish',
        'little-inventors-lamp',
      ]),
    );
    const fish = list.find((s: { slug: string }) => s.slug === 'brave-little-fish');
    expect(fish.result).toMatchObject({ stars: 3, bestScore: 2 });
    expect(fish.cover.bg).toBe('sea');
    const lamp = list.find((s: { slug: string }) => s.slug === 'little-inventors-lamp');
    expect(lamp.locked).toBe(true);
    const err = (await http().get(`/play/stories/${lamp.id}`).set(bearer(kid)).expect(403)).body;
    expect(JSON.stringify(err)).toContain('MEMBERS_ONLY');
    peers.members.add(childId);
    const full = (await http().get(`/play/stories/${lamp.id}`).set(bearer(kid)).expect(200)).body;
    expect(full.content.pages.length).toBeGreaterThan(2);
    peers.members.delete(childId);
  });

  it('staff write stories; broken links between pages are refused; drafts stay hidden', async () => {
    const admin = await adminToken();
    const trainer = await tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'] });
    const page = (id: string, extra: object = {}) => ({
      id,
      text: { ar: 'نص', en: 'Text' },
      scene: { bg: 'meadow', actors: [{ a: 'cat', x: 50, y: 50, s: 20 }] },
      ...extra,
    });
    const story = {
      slug: 'test-story',
      titleAr: 'قصة',
      titleEn: 'Story',
      summaryAr: 'ملخص',
      summaryEn: 'Summary',
      ageMin: 4,
      ageMax: 8,
      content: {
        v: 1,
        pages: [page('a', { choices: [{ label: { ar: 'هنا', en: 'Here' }, to: 'nowhere' }] })],
        questions: [],
      },
    };
    await http().post('/admin/activities/stories').set(bearer(trainer)).send(story).expect(403);
    const bad = (
      await http().post('/admin/activities/stories').set(bearer(admin)).send(story).expect(400)
    ).body;
    expect(JSON.stringify(bad)).toContain('no page with this id');
    story.content.pages = [
      page('a', { choices: [{ label: { ar: 'هنا', en: 'Here' }, to: 'b' }] }),
      page('b', { end: true }),
    ];
    const badScene = structuredClone(story);
    (badScene.content.pages[1] as { scene: { bg: string } }).scene.bg = '<script>';
    await http().post('/admin/activities/stories').set(bearer(admin)).send(badScene).expect(400);
    const created = (
      await http().post('/admin/activities/stories').set(bearer(admin)).send(story).expect(201)
    ).body;
    expect(created.published).toBe(false);
    await http().post('/admin/activities/stories').set(bearer(admin)).send(story).expect(409);

    const visible = async () =>
      (await http().get('/play/stories').set(bearer(kid)).expect(200)).body.some(
        (s: { id: string }) => s.id === created.id,
      );
    expect(await visible()).toBe(false);
    await http()
      .patch(`/admin/activities/stories/${created.id}`)
      .set(bearer(admin))
      .send({ published: true })
      .expect(200);
    expect(await visible()).toBe(true);
    await http().delete(`/admin/activities/stories/${created.id}`).set(bearer(admin)).expect(204);
    expect(await visible()).toBe(false);
    expect(await prisma.auditLog.count({ where: { targetId: created.id } })).toBe(3);
  });
});

describe('the parent log', () => {
  it('shows the best level reached and what was finished', async () => {
    // results come with sessions in real play
    for (const activity of ['maze-coding', 'science-lab'])
      await http().post('/play/sessions').set(bearer(kid)).send({ activity }).expect(201);
    const parent = await tokenFor({ sub: parentId });
    const log = (
      await http().get(`/activity-log/children/${childId}`).set(bearer(parent)).expect(200)
    ).body;
    const maze = log.activities.find((a: { slug: string }) => a.slug === 'maze-coding');
    expect(maze).toMatchObject({ bestLevel: 2, resultsDone: 2 });
    const lab = log.activities.find((a: { slug: string }) => a.slug === 'science-lab');
    expect(lab).toMatchObject({ bestLevel: null, resultsDone: 1 });
    expect(log.skills.map((s: { skill: string }) => s.skill)).toEqual(
      expect.arrayContaining(['CODING', 'SCIENCE']),
    );
  });
});

describe('admin reports (activities)', () => {
  it('totals per app for reports.read, never per child', async () => {
    await http().get('/admin/activities/reports').set(bearer(kid)).expect(404);
    await http().get('/admin/reports/activities').set(bearer(await tokenFor({ sub: parentId }))).expect(403);
    const viewer = await tokenFor({ roles: ['ADMIN'], perms: ['reports.read'] });
    const r = (await http().get('/admin/reports/activities').set(bearer(viewer)).expect(200)).body;
    expect(r.sessions).toBeGreaterThanOrEqual(2);
    expect(r.children).toBeGreaterThanOrEqual(1);
    expect(r.byActivity.map((a: { slug: string }) => a.slug)).toEqual(expect.arrayContaining(['maze-coding']));
    expect(r.resultsDone).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(r)).not.toContain(childId);
  });
});
