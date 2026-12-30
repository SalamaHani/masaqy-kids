import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { BOOK_PAGES, BOOKS_PER_DAY, REDRAWS_PER_DAY, type BookView } from '@masaqy/contracts';
import { ImageAiError, type ImageAi, type RefImage } from '../src/books/image-ai';
import { bootApp, childToken, FakePeers, MemoryStorage, PNG, tokenFor } from './helpers';

/** A drawing service that answers at once and remembers what it was asked. */
class FakeAi implements ImageAi {
  ready = true;
  calls: { prompt: string; refs: string[] }[] = [];
  async draw(prompt: string, refs: RefImage[]): Promise<Buffer> {
    this.calls.push({ prompt, refs: refs.map((r) => r.name) });
    if (prompt.includes('NOPE')) throw new ImageAiError('This idea cannot be drawn.', false);
    return PNG;
  }
}

/** a real 1×1 JPEG header is enough: the type is checked by its first bytes */
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 1)]);

let app: INestApplication;
const ai = new FakeAi();
const storage = new MemoryStorage();
const peers = new FakePeers();
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const parentId = randomUUID();
let childId: string;
let kid: string;
let parent: string;

/** waits until no page of the book is waiting or being drawn */
async function settled(id: string, token = kid): Promise<BookView> {
  for (let i = 0; i < 100; i++) {
    const book = (await http().get(`/play/books/${id}`).set(bearer(token)).expect(200))
      .body as BookView;
    if (book.status !== 'DRAWING') return book;
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error('the book never finished drawing');
}

const newBook = (body: Record<string, unknown>, token = kid) =>
  http().post('/play/books').set(bearer(token)).send(body);

beforeAll(async () => {
  app = await bootApp(storage, peers, ai);
  childId = peers.addChild(parentId, 8);
  kid = await childToken(childId, parentId);
  parent = await tokenFor({ roles: ['PARENT'], sub: parentId });
});
afterAll(() => app.close());

describe("the parent's photo of the child", () => {
  it('only the parent can add it, and only as a picture', async () => {
    const stranger = await tokenFor({ roles: ['PARENT'], sub: randomUUID() });
    await http()
      .put(`/activity-log/faces/${childId}`)
      .set(bearer(stranger))
      .attach('file', JPEG, 'me.jpg')
      .expect(404);
    await http()
      .put(`/activity-log/faces/${childId}`)
      .set(bearer(parent))
      .attach('file', Buffer.from('<svg/>'), 'me.svg')
      .expect(400);
    const set = await http()
      .put(`/activity-log/faces/${childId}`)
      .set(bearer(parent))
      .attach('file', JPEG, 'me.jpg')
      .expect(200);
    expect(set.body.hasFace).toBe(true);
    const img = await http()
      .get(`/activity-log/faces/${childId}/image`)
      .set(bearer(parent))
      .expect(200);
    expect(img.headers['content-type']).toBe('image/jpeg');
    expect((await http().get('/play/books').set(bearer(kid)).expect(200)).body).toMatchObject({
      aiReady: true,
      hasFace: true,
      booksLeftToday: BOOKS_PER_DAY,
      redrawsLeftToday: REDRAWS_PER_DAY,
    });
  });
});

describe('making a book', () => {
  let book: BookView;

  it('checks the form', async () => {
    await newBook({ title: '', idea: 'x' }).expect(400);
    await newBook({ title: 'a', idea: 'x', style: 'oil-paint' }).expect(400);
    await newBook({ title: 'a', idea: 'x', pages: ['only one'] }).expect(400);
    await newBook({ title: 'a', idea: 'x', extra: 1 }).expect(400);
  });

  it('draws seven pages, page 1 first, then the rest from page 1 and the face', async () => {
    ai.calls = [];
    const created = (
      await newBook({
        title: 'رحلتي إلى الفضاء',
        idea: 'طفل يسافر إلى القمر في صاروخ',
        style: 'cartoon',
        useFace: true,
        lang: 'ar',
      }).expect(201)
    ).body as BookView;
    expect(created.pages).toHaveLength(BOOK_PAGES);
    expect(created.pages[1]!.prompt).toContain('البطل');
    book = await settled(created.id);
    expect(book.status).toBe('READY');
    expect(book.pages.every((p) => p.status === 'READY' && p.version === 1)).toBe(true);
    expect(ai.calls).toHaveLength(BOOK_PAGES);
    expect(ai.calls[0]!.refs).toEqual(['child.jpg']);
    for (const c of ai.calls.slice(1)) expect(c.refs).toEqual(['page-1.png', 'child.jpg']);
    expect(ai.calls[0]!.prompt).toContain('طفل يسافر إلى القمر');
    expect(ai.calls[0]!.prompt).toContain('Pure black line art');
  });

  it('a page can be rewritten and redrawn, which uses up one redraw', async () => {
    await http()
      .post(`/play/books/${book.id}/pages/9/redraw`)
      .set(bearer(kid))
      .send({})
      .expect(400);
    await http()
      .post(`/play/books/${book.id}/pages/3/redraw`)
      .set(bearer(kid))
      .send({ prompt: 'البطل يرى ديناصورًا على القمر' })
      .expect(200);
    const after = await settled(book.id);
    expect(after.pages[2]).toMatchObject({
      prompt: 'البطل يرى ديناصورًا على القمر',
      status: 'READY',
      version: 2,
    });
    expect(
      (await http().get('/play/books').set(bearer(kid)).expect(200)).body.redrawsLeftToday,
    ).toBe(REDRAWS_PER_DAY - 1);
  });

  it('a coloured page is kept until the page is redrawn', async () => {
    await http()
      .put(`/play/books/${book.id}/pages/2/colored`)
      .set(bearer(kid))
      .attach('file', JPEG, 'page.png')
      .expect(400);
    const saved = (
      await http()
        .put(`/play/books/${book.id}/pages/2/colored`)
        .set(bearer(kid))
        .attach('file', PNG, 'page.png')
        .expect(200)
    ).body as BookView;
    expect(saved.pages[1]!.hasColored).toBe(true);
    const img = await http()
      .get(`/play/books/${book.id}/pages/2/image?colored=1`)
      .set(bearer(kid))
      .expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    await http()
      .post(`/play/books/${book.id}/pages/2/redraw`)
      .set(bearer(kid))
      .send({})
      .expect(200);
    expect((await settled(book.id)).pages[1]!.hasColored).toBe(false);
  });

  it('downloads as a PDF book', async () => {
    const res = await http()
      .get(`/play/books/${book.id}/pdf`)
      .set(bearer(kid))
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect((res.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
  });

  it("is the child's own", async () => {
    const other = await childToken(peers.addChild(parentId), parentId);
    await http().get(`/play/books/${book.id}`).set(bearer(other)).expect(404);
    await http().get(`/play/books/${book.id}/pages/1/image`).set(bearer(other)).expect(404);
    await http().delete(`/play/books/${book.id}`).set(bearer(other)).expect(404);
  });

  it('a page the service refuses is marked failed, with a reason', async () => {
    const pages = Array.from({ length: BOOK_PAGES }, (_, i) =>
      i === 4 ? 'NOPE' : `page ${i + 1}`,
    );
    const created = (await newBook({ title: 'b', idea: 'a cat', pages }).expect(201))
      .body as BookView;
    const done = await settled(created.id);
    expect(done.status).toBe('PARTIAL');
    expect(done.pages[4]).toMatchObject({ status: 'FAILED', error: 'This idea cannot be drawn.' });
  });

  it(`allows ${BOOKS_PER_DAY} new books a day`, async () => {
    // two books so far today; one more is allowed
    const third = (await newBook({ title: 'c', idea: 'a dog' }).expect(201)).body as BookView;
    await settled(third.id);
    await newBook({ title: 'd', idea: 'a fish' }).expect(429);
  });

  it('deleting a book deletes its pictures', async () => {
    const before = [...storage.files.keys()].filter((k) => k.includes(book.id)).length;
    expect(before).toBeGreaterThan(0);
    await http().delete(`/play/books/${book.id}`).set(bearer(kid)).expect(204);
    expect([...storage.files.keys()].filter((k) => k.includes(book.id))).toHaveLength(0);
    await http().get(`/play/books/${book.id}`).set(bearer(kid)).expect(404);
  });
});
