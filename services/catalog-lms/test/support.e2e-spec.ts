import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common';
import { adminToken, bootApp, fakeChild, fakeIdentity, tokenFor } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });

const parentId = randomUUID();
const childId = randomUUID();
let parent: string;
let admin: string;

beforeAll(async () => {
  app = await bootApp();
  prisma = app.get(PrismaService);
  fakeChild(childId, parentId, 'Lina');
  parent = await tokenFor({ sub: parentId });
  admin = await adminToken();
});
afterAll(() => app.close());

const open = (token: string, body: Record<string, unknown>) =>
  http().post('/support/tickets').set(bearer(token)).send(body);
const ticket = {
  subject: 'Cannot see the lesson',
  category: 'LEARNING',
  body: 'The second lesson does not open on the tablet.',
};

describe('support tickets', () => {
  it('a parent opens a ticket about their own child; the team is alerted without personal data', async () => {
    await open(parent, { ...ticket, body: 'short' }).expect(400);
    await open(parent, { ...ticket, category: 'GOSSIP' }).expect(400);
    await open(parent, { ...ticket, childId: randomUUID() }).expect(400);
    const t = (await open(parent, { ...ticket, childId }).expect(201)).body;
    expect(t).toMatchObject({ status: 'OPEN', childId, subject: ticket.subject });
    expect(t.number).toBeGreaterThanOrEqual(1001);
    expect(t.messages).toHaveLength(1);
    const ev = await prisma.outboxEvent.findFirstOrThrow({
      where: { type: 'support.ticket.opened' },
    });
    expect(ev.payload).toEqual({ ticketId: t.id, number: t.number });
  });

  it('only the requester sees a ticket; children and other parents cannot', async () => {
    const t = (await open(parent, ticket).expect(201)).body;
    const other = await tokenFor({});
    await http().get(`/support/tickets/${t.id}`).set(bearer(other)).expect(404);
    await http()
      .post(`/support/tickets/${t.id}/messages`)
      .set(bearer(other))
      .send({ body: 'hi' })
      .expect(404);
    expect((await http().get('/support/tickets').set(bearer(other)).expect(200)).body).toEqual([]);
    const kid = await tokenFor({ scope: 'child', roles: ['CHILD'], pid: parentId });
    const res = await http().get('/support/tickets').set(bearer(kid));
    expect(res.status).toBe(403);
    await http().get('/admin/support/tickets').set(bearer(parent)).expect(403);
  });

  it('staff answer: the status flips and the parent is notified; a parent reply reopens it', async () => {
    const t = (await open(parent, ticket).expect(201)).body;
    const a = (
      await http()
        .post(`/admin/support/tickets/${t.id}/messages`)
        .set(bearer(admin))
        .send({ body: 'Please update the app.' })
        .expect(200)
    ).body;
    expect(a).toMatchObject({ status: 'ANSWERED', requesterId: parentId });
    const ev = await prisma.outboxEvent.findFirstOrThrow({
      where: { type: 'support.ticket.replied', payload: { path: ['ticketId'], equals: t.id } },
    });
    expect(ev.payload).toMatchObject({ parentId, number: t.number, subject: ticket.subject });

    const mine = (await http().get(`/support/tickets/${t.id}`).set(bearer(parent)).expect(200))
      .body;
    expect(mine.messages.map((m: { fromStaff: boolean }) => m.fromStaff)).toEqual([false, true]);
    const back = (
      await http()
        .post(`/support/tickets/${t.id}/messages`)
        .set(bearer(parent))
        .send({ body: 'Thanks, it works.' })
        .expect(200)
    ).body;
    expect(back.status).toBe('OPEN');
    expect(
      (await http().post(`/support/tickets/${t.id}/close`).set(bearer(parent)).expect(200)).body
        .status,
    ).toBe('CLOSED');

    const list = (
      await http().get('/admin/support/tickets?status=CLOSED').set(bearer(admin)).expect(200)
    ).body;
    expect(list.items.map((x: { id: string }) => x.id)).toContain(t.id);
    const counts = (
      await http().get('/admin/support/tickets/counts').set(bearer(admin)).expect(200)
    ).body;
    expect(counts.CLOSED).toBeGreaterThanOrEqual(1);
    expect(await prisma.auditLog.count({ where: { targetId: t.id } })).toBe(1);
  });

  it('caps open tickets per person; identity down blocks only tickets about a child', async () => {
    const busy = await tokenFor({});
    for (let i = 0; i < 5; i++) await open(busy, ticket).expect(201);
    const err = (await open(busy, ticket).expect(409)).body;
    expect(JSON.stringify(err)).toContain('TOO_MANY_TICKETS');
    fakeIdentity.down = true;
    await open(parent, { ...ticket, childId }).expect(503);
    await open(parent, ticket).expect(201);
    fakeIdentity.down = false;
  });
});
