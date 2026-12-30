import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/common';
import { OrdersService } from '../src/orders.service';
import { adminToken, bootApp, FakeMoyasar, FakePeers, tokenFor } from './helpers';

let app: INestApplication;
let prisma: PrismaService;
const moyasar = new FakeMoyasar();
const peers = new FakePeers();
const http = () => request(app.getHttpServer());
const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
const parentId = randomUUID();
const parent = () => tokenFor({ roles: ['PARENT'], sub: parentId });
const cohortId = randomUUID();
let childId: string;

let parentToken: string;
const checkout = (overrides: Record<string, unknown> = {}, token?: string) =>
  http()
    .post('/billing/checkout')
    .set(bearer(token ?? parentToken))
    .send({ cohortId, childId, acceptTerms: true, lang: 'ar', ...overrides });

const webhook = (invoiceId: string, extra: Record<string, unknown> = {}) =>
  http()
    .post('/billing/webhooks/moyasar')
    .send({
      id: randomUUID(),
      type: 'payment_paid',
      created_at: new Date().toISOString(),
      secret_token: process.env.MOYASAR_WEBHOOK_SECRET,
      live: false,
      account_name: 'test',
      data: { id: randomUUID(), status: 'paid', invoice_id: invoiceId },
      ...extra,
    });

const order = (id: string) => prisma.order.findUniqueOrThrow({ where: { id } });

beforeAll(async () => {
  app = await bootApp(moyasar, peers);
  prisma = app.get(PrismaService);
  childId = peers.addChild(parentId);
  parentToken = await parent();
});
afterAll(() => app.close());

describe('checkout', () => {
  it('only for your own child, only with the terms accepted, only when a seat is free', async () => {
    await checkout({ childId: peers.addChild(randomUUID()) }).expect(404);
    expect(JSON.stringify((await checkout({ acceptTerms: false }).expect(409)).body)).toContain(
      'TERMS',
    );
    peers.nextReserveConflict = 'FULL';
    expect(JSON.stringify((await checkout().expect(409)).body)).toContain('FULL');
    // a child token cannot buy
    const kid = await tokenFor({ roles: ['CHILD'], scope: 'child', sub: childId });
    await checkout({}, kid).expect(403);
  });

  it('holds a seat and opens a Moyasar page for the course price; no child data goes to Moyasar', async () => {
    const res = (await checkout().expect(200)).body;
    expect(res).toMatchObject({ status: 'PENDING' });
    expect(res.checkoutUrl).toMatch(/^https:\/\/checkout\.test\/invoices\//);
    const o = await order(res.orderId);
    expect(o).toMatchObject({ amountHalalas: 45050, provider: 'MOYASAR', status: 'PENDING' });
    const inv = moyasar.invoices.get(o.providerInvoiceId!)!;
    expect(inv).toMatchObject({ amount: 45050, currency: 'SAR' });
    expect(inv.description).not.toContain('ليان');
    expect(peers.seats.get(o.enrollmentId)!.status).toBe('PENDING');
  });

  it('a payment page that cannot open fails cleanly and gives the seat back', async () => {
    moyasar.failNextCreate = true;
    expect(JSON.stringify((await checkout().expect(409)).body)).toContain('PROVIDER');
    const o = await prisma.order.findFirstOrThrow({ where: { statusReason: 'PROVIDER_ERROR' } });
    expect(o.status).toBe('FAILED');
    expect(peers.seats.get(o.enrollmentId)!.status).toBe('CANCELLED');
  });

  it('a free course is confirmed at once, without a payment page', async () => {
    peers.priceHalalas = 0;
    try {
      const res = (await checkout().expect(200)).body;
      expect(res).toEqual({ orderId: expect.any(String), status: 'PAID', checkoutUrl: null });
      const o = await order(res.orderId);
      expect(o).toMatchObject({ provider: 'FREE', status: 'PAID' });
      expect(o.number).toMatch(/^MK-\d{4}-\d{6}$/);
      expect(peers.seats.get(o.enrollmentId)!.status).toBe('ACTIVE');
    } finally {
      peers.priceHalalas = 45050;
    }
  });
});

describe('payment results come from Moyasar, never from the browser', () => {
  it('returning from the page: still unpaid, then paid → a receipt number and a confirmed seat', async () => {
    const { orderId } = (await checkout().expect(200)).body;
    const o = await order(orderId);
    let view = (
      await http()
        .post(`/billing/orders/${orderId}/refresh`)
        .set(bearer(await parent()))
        .expect(200)
    ).body;
    expect(view.status).toBe('PENDING');

    const paymentId = moyasar.pay(o.providerInvoiceId!);
    view = (
      await http()
        .post(`/billing/orders/${orderId}/refresh`)
        .set(bearer(await parent()))
        .expect(200)
    ).body;
    expect(view).toMatchObject({ status: 'PAID', checkoutUrl: null });
    expect(view.number).toMatch(/^MK-\d{4}-\d{6}$/);
    expect(peers.seats.get(o.enrollmentId)!.status).toBe('ACTIVE');
    expect((await order(orderId)).providerPaymentId).toBe(paymentId);

    // another parent sees nothing
    await http()
      .get(`/billing/orders/${orderId}`)
      .set(bearer(await tokenFor()))
      .expect(404);
    const list = (
      await http()
        .get('/billing/orders')
        .set(bearer(await parent()))
        .expect(200)
    ).body;
    expect(list.map((x: { id: string }) => x.id)).toContain(orderId);
  });

  it('a paid invoice with the wrong amount is not accepted', async () => {
    const { orderId } = (await checkout().expect(200)).body;
    moyasar.pay((await order(orderId)).providerInvoiceId!, 100);
    const view = (
      await http()
        .post(`/billing/orders/${orderId}/refresh`)
        .set(bearer(await parent()))
        .expect(200)
    ).body;
    expect(view.status).toBe('PENDING');
  });
});

describe('the Moyasar webhook', () => {
  it('needs the secret token; runs once per event; ignores the other mode', async () => {
    const { orderId } = (await checkout().expect(200)).body;
    const invoiceId = (await order(orderId)).providerInvoiceId!;
    moyasar.pay(invoiceId);

    await webhook(invoiceId, { secret_token: 'x'.repeat(40) }).expect(401);
    expect((await webhook(invoiceId, { live: true }).expect(200)).body).toMatchObject({
      ignored: 'mode',
    });
    expect((await order(orderId)).status).toBe('PENDING');

    const eventId = randomUUID();
    await webhook(invoiceId, { id: eventId }).expect(200);
    expect((await order(orderId)).status).toBe('PAID');
    expect((await webhook(invoiceId, { id: eventId }).expect(200)).body).toMatchObject({
      duplicate: true,
    });
  });

  it('a body that claims "paid" changes nothing unless Moyasar agrees', async () => {
    const { orderId } = (await checkout().expect(200)).body;
    await webhook((await order(orderId)).providerInvoiceId!).expect(200);
    expect((await order(orderId)).status).toBe('PENDING');
  });
});

describe('expiry, cancelling, late payments and refunds', () => {
  it('an expired hold is cancelled at Moyasar and the seat is released', async () => {
    const { orderId } = (await checkout().expect(200)).body;
    await prisma.order.update({
      where: { id: orderId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await app.get(OrdersService).sweep();
    const o = await order(orderId);
    expect(o).toMatchObject({ status: 'CANCELLED', statusReason: 'EXPIRED' });
    expect(moyasar.invoices.get(o.providerInvoiceId!)!.status).toBe('canceled');
    expect(peers.seats.get(o.enrollmentId)!.status).toBe('CANCELLED');
  });

  it('the parent can cancel an unpaid order', async () => {
    const { orderId } = (await checkout().expect(200)).body;
    const view = (
      await http()
        .post(`/billing/orders/${orderId}/cancel`)
        .set(bearer(await parent()))
        .expect(200)
    ).body;
    expect(view).toMatchObject({ status: 'CANCELLED', statusReason: 'PARENT_CANCELLED' });
    await http()
      .post(`/billing/orders/${orderId}/cancel`)
      .set(bearer(await parent()))
      .expect(409);
  });

  it('a payment after the hold ended still wins, or is refunded if the seat is gone', async () => {
    // seat still free: the late payment gets the place
    let { orderId } = (await checkout().expect(200)).body;
    let o = await order(orderId);
    await prisma.order.update({
      where: { id: orderId },
      data: { status: 'CANCELLED', cancelledAt: new Date(), statusReason: 'EXPIRED' },
    });
    await peers.release(o.enrollmentId);
    moyasar.pay(o.providerInvoiceId!);
    await webhook(o.providerInvoiceId!).expect(200);
    expect((await order(orderId)).status).toBe('PAID');

    // seat gone: the money goes back automatically
    ({ orderId } = (await checkout().expect(200)).body);
    o = await order(orderId);
    await prisma.order.update({
      where: { id: orderId },
      data: { status: 'CANCELLED', cancelledAt: new Date(), statusReason: 'EXPIRED' },
    });
    await peers.release(o.enrollmentId);
    peers.seatGone = true;
    try {
      const paymentId = moyasar.pay(o.providerInvoiceId!);
      await webhook(o.providerInvoiceId!).expect(200);
      expect(await order(orderId)).toMatchObject({
        status: 'REFUNDED',
        statusReason: 'SEAT_UNAVAILABLE',
      });
      expect(moyasar.refunds).toContain(paymentId);
    } finally {
      peers.seatGone = false;
    }
  });

  it('staff with payments.refund refund a paid order; the place is released', async () => {
    const { orderId } = (await checkout().expect(200)).body;
    const o = await order(orderId);
    const paymentId = moyasar.pay(o.providerInvoiceId!);
    await http()
      .post(`/billing/orders/${orderId}/refresh`)
      .set(bearer(await parent()))
      .expect(200);

    const trainer = await tokenFor({ roles: ['TRAINER'], perms: ['cohorts.teach'] });
    await http().get('/admin/billing/orders').set(bearer(trainer)).expect(403);
    await http()
      .post(`/admin/billing/orders/${orderId}/refund`)
      .set(bearer(await parent()))
      .send({ reason: 'x' })
      .expect(403);
    const admin = await adminToken();
    await http()
      .post(`/admin/billing/orders/${orderId}/refund`)
      .set(bearer(admin))
      .send({ reason: '' })
      .expect(400);
    const done = (
      await http()
        .post(`/admin/billing/orders/${orderId}/refund`)
        .set(bearer(admin))
        .send({ reason: 'الطفل مريض' })
        .expect(200)
    ).body;
    expect(done).toMatchObject({ status: 'REFUNDED', statusReason: 'الطفل مريض' });
    expect(moyasar.refunds).toContain(paymentId);
    expect(peers.seats.get(o.enrollmentId)!.status).toBe('CANCELLED');
    await http()
      .post(`/admin/billing/orders/${orderId}/refund`)
      .set(bearer(admin))
      .send({ reason: 'again' })
      .expect(409);

    const list = (
      await http()
        .get('/admin/billing/orders')
        .query({ status: 'REFUNDED' })
        .set(bearer(admin))
        .expect(200)
    ).body;
    expect(list.every((x: { status: string }) => x.status === 'REFUNDED')).toBe(true);
    expect(list.map((x: { id: string }) => x.id)).toContain(orderId);

    // paid and refunded each wrote one event for the notifications service, with no contact data
    const events = await prisma.outboxEvent.findMany({
      where: { payload: { path: ['orderId'], equals: orderId } },
      orderBy: { createdAt: 'asc' },
    });
    expect(events.map((e) => e.type)).toEqual(['billing.order.paid', 'billing.order.refunded']);
    expect(events[0]!.payload).toMatchObject({
      parentId,
      amount: o.amountHalalas,
      childName: o.childName,
    });
    expect(JSON.stringify(events)).not.toMatch(/@|secret|token/i);
  });

  it('the database refuses impossible states', async () => {
    const { orderId } = (await checkout().expect(200)).body;
    // paid without a receipt number / refunded without a date
    await expect(
      prisma.order.update({ where: { id: orderId }, data: { status: 'PAID', paidAt: new Date() } }),
    ).rejects.toThrow();
    await expect(
      prisma.order.update({ where: { id: orderId }, data: { status: 'REFUNDED' } }),
    ).rejects.toThrow();
    await expect(
      prisma.order.update({ where: { id: orderId }, data: { amountHalalas: -1 } }),
    ).rejects.toThrow();
  });
});
