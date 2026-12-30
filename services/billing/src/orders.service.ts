import { randomUUID, timingSafeEqual } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import type {
  AccessTokenClaims,
  AdminOrderView,
  CheckoutResult,
  OrderView,
} from '@masaqy/contracts';
import { z } from 'zod';
import { outboxEvent } from '@masaqy/nest-common';
import { Prisma, type Order } from '../generated/prisma';
import { AuditService, PrismaService, type RequestContext } from './common';
import { BILLING_CONFIG, type BillingConfig } from './config';
import { MOYASAR, type MoyasarClient, type MoyasarInvoice } from './moyasar';
import { PEERS, PeerConflict, type Peers } from './peers';

const checkoutSchema = z
  .object({
    cohortId: z.string().uuid(),
    childId: z.string().uuid(),
    acceptTerms: z.literal(true, { errorMap: () => ({ message: 'TERMS' }) }),
    lang: z.enum(['ar', 'en']).default('ar'),
  })
  .strict();
const refundSchema = z.object({ reason: z.string().trim().min(3).max(300) }).strict();

const issues = (e: z.ZodError) =>
  e.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`);
const L = (ar: string, en: string) => ({ ar, en });

/** Checkout refusals the website explains to the parent. */
const refusal = (code: string, message: string) => new ConflictException({ message, code });

export function orderView(o: Order): OrderView {
  return {
    id: o.id,
    number: o.number,
    status: o.status,
    childId: o.childId,
    childName: o.childName,
    cohortId: o.cohortId,
    courseSlug: o.courseSlug,
    courseName: L(o.courseNameAr, o.courseNameEn),
    programName: L(o.programNameAr, o.programNameEn),
    cohortStartsAt: o.cohortStartsAt?.toISOString() ?? null,
    amountHalalas: o.amountHalalas,
    currency: 'SAR',
    provider: o.provider,
    checkoutUrl: o.status === 'PENDING' ? o.checkoutUrl : null,
    expiresAt: o.expiresAt.toISOString(),
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt?.toISOString() ?? null,
    failedAt: o.failedAt?.toISOString() ?? null,
    cancelledAt: o.cancelledAt?.toISOString() ?? null,
    refundedAt: o.refundedAt?.toISOString() ?? null,
    statusReason: o.statusReason,
  };
}

const adminView = (o: Order): AdminOrderView => ({
  ...orderView(o),
  parentId: o.parentId,
  providerPaymentId: o.providerPaymentId,
});

/** the states from which a confirmed payment still wins (it may arrive after a hold expired) */
const PAYABLE = ['PENDING', 'CANCELLED', 'FAILED'] as const;

/**
 * Orders and payments (ADR 0016).
 *
 * The truth about a payment always comes from Moyasar's API (GET invoice), never from the browser
 * or from a webhook body: the webhook and the parent's return only tell us *when* to look.
 * Every state change is a guarded UPDATE (WHERE status IN ...), so the webhook, the parent's
 * return and the sweeper can race safely; whoever wins applies the side effects once.
 */
@Injectable()
export class OrdersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OrdersService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(BILLING_CONFIG) private readonly config: BillingConfig,
    @Inject(MOYASAR) private readonly moyasar: MoyasarClient,
    @Inject(PEERS) private readonly peers: Peers,
  ) {}

  onModuleInit() {
    // every minute: close expired holds, finish anything half done (tests call sweep() directly)
    if (this.config.NODE_ENV !== 'test')
      this.timer = setInterval(
        () => void this.sweep().catch((err) => this.logger.error({ err }, 'sweep failed')),
        60_000,
      );
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  // ---------- checkout ----------

  async checkout(
    me: AccessTokenClaims,
    body: unknown,
    ctx: RequestContext,
  ): Promise<CheckoutResult> {
    const r = checkoutSchema.safeParse(body);
    if (!r.success) {
      if (r.error.issues.some((i) => i.message === 'TERMS'))
        throw refusal('TERMS', 'Accept the terms first.');
      throw new BadRequestException({ message: issues(r.error) });
    }
    const input = r.data;
    // the child must be the caller's own; anything else looks like "not found"
    const child = await this.peers.child(input.childId);
    if (!child || child.parentId !== me.sub) throw new NotFoundException('Child not found.');

    const orderId = randomUUID();
    let hold;
    try {
      hold = await this.peers.reserve({
        orderId,
        cohortId: input.cohortId,
        childId: child.id,
        parentId: me.sub,
        childName: child.displayName,
        childAge: new Date().getFullYear() - child.birthYear,
        holdMinutes: this.config.CHECKOUT_HOLD_MINUTES,
      });
    } catch (err) {
      if (err instanceof PeerConflict) throw refusal(err.code, 'This place cannot be booked.');
      throw err;
    }

    const now = new Date();
    const free = hold.priceHalalas === 0;
    const order = await this.prisma.order.create({
      data: {
        id: orderId,
        parentId: me.sub,
        childId: child.id,
        childName: child.displayName,
        cohortId: input.cohortId,
        enrollmentId: hold.enrollmentId,
        courseSlug: hold.courseSlug,
        courseNameAr: hold.courseName.ar,
        courseNameEn: hold.courseName.en,
        programNameAr: hold.programName.ar,
        programNameEn: hold.programName.en,
        cohortStartsAt: hold.startsAt ? new Date(hold.startsAt) : null,
        amountHalalas: hold.priceHalalas,
        provider: free ? 'FREE' : 'MOYASAR',
        termsVersion: this.config.TERMS_VERSION,
        termsAcceptedAt: now,
        expiresAt: new Date(hold.holdExpiresAt),
      },
    });
    await this.audit.record(
      {
        action: 'billing.checkout_started',
        actorId: me.sub,
        targetType: 'order',
        targetId: order.id,
        metadata: { cohortId: input.cohortId, amount: order.amountHalalas },
      },
      ctx,
    );

    if (free) {
      await this.markPaid(order, null);
      return { orderId, status: 'PAID', checkoutUrl: null };
    }

    let invoice: MoyasarInvoice;
    try {
      const back = `${this.config.PUBLIC_WEB_URL}/${input.lang}/parent/orders/${orderId}`;
      invoice = await this.moyasar.createInvoice({
        amount: order.amountHalalas,
        currency: 'SAR',
        // no child data goes to the payment provider
        description: `MASAQY Kids · ${hold.courseName.en || hold.courseName.ar}`,
        success_url: `${back}?from=checkout`,
        back_url: back,
        expired_at: order.expiresAt.toISOString(),
      });
    } catch (err) {
      this.logger.error({ err, orderId }, 'invoice creation failed');
      await this.close(order, 'FAILED', 'PROVIDER_ERROR');
      throw refusal('PROVIDER', 'The payment page could not be opened. Try again shortly.');
    }
    await this.prisma.order.update({
      where: { id: orderId },
      data: { providerInvoiceId: invoice.id, checkoutUrl: invoice.url },
    });
    return { orderId, status: 'PENDING', checkoutUrl: invoice.url };
  }

  // ---------- state changes ----------

  /** A confirmed payment (or a free order): give it a receipt number, then confirm the seat. */
  private async markPaid(order: Order, paymentId: string | null) {
    const won = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ n: bigint }[]>`SELECT nextval('receipt_seq') AS n`;
      const n = rows[0]!.n;
      const number = `MK-${new Date().getFullYear()}-${String(n).padStart(6, '0')}`;
      const res = await tx.order.updateMany({
        where: { id: order.id, status: { in: [...PAYABLE] } },
        data: {
          status: 'PAID',
          number,
          paidAt: new Date(),
          providerPaymentId: paymentId,
          statusReason: '',
        },
      });
      if (res.count !== 1) return false;
      await tx.outboxEvent.create({
        data: outboxEvent('billing.order.paid', {
          orderId: order.id,
          parentId: order.parentId,
          childName: order.childName,
          courseName: { ar: order.courseNameAr, en: order.courseNameEn },
          amount: order.amountHalalas,
          currency: order.currency,
          receiptNumber: number,
        }),
      });
      return true;
    });
    if (!won) return;
    await this.audit.record({
      action: 'billing.order_paid',
      actorId: null,
      targetType: 'order',
      targetId: order.id,
      metadata: { amount: order.amountHalalas },
    });
    await this.confirmSeat(order.id);
  }

  /** Turns the held seat into a place. If the seat is gone (a very late payment), refund. */
  private async confirmSeat(orderId: string) {
    const order = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status !== 'PAID' || order.enrollmentConfirmedAt) return;
    try {
      await this.peers.confirm(order.enrollmentId, order.id);
      await this.prisma.order.update({
        where: { id: order.id },
        data: { enrollmentConfirmedAt: new Date() },
      });
    } catch (err) {
      if (err instanceof PeerConflict && err.code === 'SEAT_GONE') {
        await this.refundOrder(order, 'SEAT_UNAVAILABLE', null);
        return;
      }
      // the course service was unreachable: the sweeper tries again
      this.logger.warn({ err, orderId }, 'seat confirmation postponed');
    }
  }

  /** PENDING → FAILED or CANCELLED, and the seat goes back. */
  private async close(order: Order, to: 'FAILED' | 'CANCELLED', reason: string) {
    const now = new Date();
    const res = await this.prisma.order.updateMany({
      where: { id: order.id, status: 'PENDING' },
      data:
        to === 'FAILED'
          ? { status: 'FAILED', failedAt: now, statusReason: reason }
          : { status: 'CANCELLED', cancelledAt: now, statusReason: reason },
    });
    if (!res.count) return;
    await this.peers
      .release(order.enrollmentId, order.id)
      .catch((err) => this.logger.error({ err, orderId: order.id }, 'seat release failed'));
    await this.audit.record({
      action: `billing.order_${to.toLowerCase()}`,
      actorId: null,
      targetType: 'order',
      targetId: order.id,
      metadata: { reason },
    });
  }

  /** PAID → REFUNDED: money back through Moyasar (unless free or already refunded there). */
  private async refundOrder(
    order: Order,
    reason: string,
    actorId: string | null,
    atProvider = true,
  ) {
    if (atProvider && order.provider === 'MOYASAR') {
      if (!order.providerPaymentId)
        throw new ConflictException('This order has no payment to refund.');
      try {
        await this.moyasar.refundPayment(order.providerPaymentId);
      } catch (err) {
        this.logger.error({ err, orderId: order.id }, 'refund failed');
        throw new ServiceUnavailableException('The refund could not be made. Try again shortly.');
      }
    }
    const refunded = await this.prisma.$transaction(async (tx) => {
      const res = await tx.order.updateMany({
        where: { id: order.id, status: 'PAID' },
        data: {
          status: 'REFUNDED',
          refundedAt: new Date(),
          statusReason: reason,
          refundedBy: actorId,
        },
      });
      if (res.count !== 1) return false;
      await tx.outboxEvent.create({
        data: outboxEvent('billing.order.refunded', {
          orderId: order.id,
          parentId: order.parentId,
          childName: order.childName,
          courseName: { ar: order.courseNameAr, en: order.courseNameEn },
          amount: order.amountHalalas,
          currency: order.currency,
        }),
      });
      return true;
    });
    if (!refunded) return;
    await this.peers
      .release(order.enrollmentId, order.id)
      .catch((err) => this.logger.error({ err, orderId: order.id }, 'seat release failed'));
    await this.audit.record({
      action: 'billing.order_refunded',
      actorId,
      targetType: 'order',
      targetId: order.id,
      metadata: { reason, amount: order.amountHalalas },
    });
  }

  /**
   * Looks at Moyasar and applies what it says. Safe to call any number of times, from anywhere
   * (the parent's return, a webhook, the sweeper).
   */
  async reconcile(orderId: string): Promise<Order> {
    let order = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    if (order.status === 'PAID') {
      await this.confirmSeat(order.id);
    } else if (
      order.provider === 'MOYASAR' &&
      order.providerInvoiceId &&
      order.status !== 'REFUNDED'
    ) {
      let invoice: MoyasarInvoice | null = null;
      try {
        invoice = await this.moyasar.getInvoice(order.providerInvoiceId);
      } catch (err) {
        this.logger.warn({ err, orderId }, 'invoice not readable now');
      }
      if (invoice) await this.apply(order, invoice);
    } else if (order.status === 'PENDING' && order.expiresAt <= new Date()) {
      await this.close(order, 'CANCELLED', 'EXPIRED');
    }
    order = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
    // a PAID order whose payment was refunded in the Moyasar dashboard
    if (order.status === 'PAID' && order.provider === 'MOYASAR' && order.providerInvoiceId) {
      const invoice = await this.moyasar.getInvoice(order.providerInvoiceId).catch(() => null);
      if (invoice?.status === 'refunded') {
        await this.refundOrder(order, 'REFUNDED_AT_PROVIDER', null, false);
        order = await this.prisma.order.findUniqueOrThrow({ where: { id: orderId } });
      }
    }
    return order;
  }

  private async apply(order: Order, invoice: MoyasarInvoice): Promise<void> {
    if (invoice.id !== order.providerInvoiceId) return;
    if (invoice.status === 'paid') {
      // never accept a different amount or currency than the order
      if (invoice.amount !== order.amountHalalas || invoice.currency !== 'SAR') {
        this.logger.error({ orderId: order.id }, 'paid invoice does not match the order');
        await this.audit.record({
          action: 'billing.amount_mismatch',
          actorId: null,
          targetType: 'order',
          targetId: order.id,
          metadata: { invoiceAmount: invoice.amount, currency: invoice.currency },
        });
        return;
      }
      const payment = invoice.payments?.find((p) => p.status === 'paid' || p.status === 'captured');
      await this.markPaid(order, payment?.id ?? null);
      return;
    }
    if (order.status !== 'PENDING') return;
    if (invoice.status === 'failed') return this.close(order, 'FAILED', 'PAYMENT_FAILED');
    if (['canceled', 'expired', 'voided'].includes(invoice.status))
      return this.close(
        order,
        'CANCELLED',
        invoice.status === 'expired' ? 'EXPIRED' : 'CANCELLED_AT_PROVIDER',
      );
    // still open (initiated / on_hold): close it ourselves once the hold is over
    if (order.expiresAt <= new Date()) {
      const cancelled = await this.moyasar.cancelInvoice(invoice.id).catch(() => null);
      // it may have been paid in the last second: look again before giving the seat away
      if (cancelled?.status === 'paid') return this.apply(order, cancelled);
      if (cancelled || invoice.status === 'initiated')
        return this.close(order, 'CANCELLED', 'EXPIRED');
    }
  }

  // ---------- the parent ----------

  private async own(me: AccessTokenClaims, id: string) {
    const o = await this.prisma.order.findFirst({ where: { id, parentId: me.sub } });
    if (!o) throw new NotFoundException('Order not found.');
    return o;
  }

  async mine(me: AccessTokenClaims) {
    const rows = await this.prisma.order.findMany({
      where: { parentId: me.sub },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map(orderView);
  }

  async get(me: AccessTokenClaims, id: string) {
    return orderView(await this.own(me, id));
  }

  /** The parent came back from the payment page (or pressed "check again"). */
  async refresh(me: AccessTokenClaims, id: string) {
    const o = await this.own(me, id);
    return orderView(await this.reconcile(o.id));
  }

  async cancelPending(me: AccessTokenClaims, id: string, ctx: RequestContext) {
    const o = await this.own(me, id);
    if (o.status !== 'PENDING')
      throw new ConflictException('Only an unpaid order can be cancelled.');
    if (o.providerInvoiceId) {
      const inv = await this.moyasar.cancelInvoice(o.providerInvoiceId).catch(async (err) => {
        // it may have just been paid: then the payment wins
        this.logger.warn({ err, orderId: o.id }, 'invoice cancel failed');
        return this.moyasar.getInvoice(o.providerInvoiceId!).catch(() => null);
      });
      if (inv?.status === 'paid') {
        await this.apply(o, inv);
        return orderView(await this.prisma.order.findUniqueOrThrow({ where: { id } }));
      }
    }
    await this.close(o, 'CANCELLED', 'PARENT_CANCELLED');
    await this.audit.record(
      { action: 'billing.cancel_requested', actorId: me.sub, targetType: 'order', targetId: o.id },
      ctx,
    );
    return orderView(await this.prisma.order.findUniqueOrThrow({ where: { id } }));
  }

  // ---------- staff ----------

  async adminList(q: { status?: unknown; q?: unknown }) {
    const status = ['PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED'].find(
      (s) => s === q.status,
    );
    const text = typeof q.q === 'string' ? q.q.trim().slice(0, 40) : '';
    const rows = await this.prisma.order.findMany({
      where: {
        ...(status ? { status: status as Order['status'] } : {}),
        ...(text
          ? {
              OR: [
                { number: { contains: text.toUpperCase() } },
                { childName: { contains: text, mode: 'insensitive' } },
                { courseNameAr: { contains: text } },
                { courseNameEn: { contains: text, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map(adminView);
  }

  async adminGet(id: string) {
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) throw new NotFoundException('Order not found.');
    return adminView(o);
  }

  async refund(me: AccessTokenClaims, id: string, body: unknown, ctx: RequestContext) {
    const r = refundSchema.safeParse(body);
    if (!r.success) throw new BadRequestException({ message: issues(r.error) });
    const o = await this.prisma.order.findUnique({ where: { id } });
    if (!o) throw new NotFoundException('Order not found.');
    if (o.status !== 'PAID') throw new ConflictException('Only a paid order can be refunded.');
    await this.refundOrder(o, r.data.reason, me.sub);
    await this.audit.record(
      { action: 'billing.refund_requested', actorId: me.sub, targetType: 'order', targetId: id },
      ctx,
    );
    return adminView(await this.prisma.order.findUniqueOrThrow({ where: { id } }));
  }

  // ---------- Moyasar webhook ----------

  /**
   * The secret token proves the call is from Moyasar; the event id makes it run once. The body is
   * only a hint: the invoice is read back from Moyasar before anything changes.
   */
  async webhook(body: unknown) {
    const b = (body ?? {}) as {
      id?: unknown;
      type?: unknown;
      secret_token?: unknown;
      live?: unknown;
      data?: { invoice_id?: unknown } | null;
    };
    const given = Buffer.from(typeof b.secret_token === 'string' ? b.secret_token : '');
    const expected = Buffer.from(this.config.MOYASAR_WEBHOOK_SECRET);
    if (given.length !== expected.length || !timingSafeEqual(given, expected))
      throw new UnauthorizedException('Invalid webhook token.');
    if (typeof b.id !== 'string' || typeof b.type !== 'string' || b.id.length > 64)
      throw new BadRequestException('Malformed webhook.');
    // test events never touch a live account and the other way round
    const liveKey = this.config.MOYASAR_SECRET_KEY.startsWith('sk_live_');
    if (b.live !== liveKey) return { ok: true, ignored: 'mode' };

    const invoiceId = typeof b.data?.invoice_id === 'string' ? b.data.invoice_id : null;
    const order = invoiceId
      ? await this.prisma.order.findUnique({ where: { providerInvoiceId: invoiceId } })
      : null;
    try {
      await this.prisma.webhookEvent.create({
        data: {
          providerEventId: b.id,
          type: b.type.slice(0, 40),
          live: b.live === true,
          orderId: order?.id ?? null,
        },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002')
        return { ok: true, duplicate: true };
      throw err;
    }
    if (order) await this.reconcile(order.id);
    await this.prisma.webhookEvent.update({
      where: { providerEventId: b.id },
      data: { processedAt: new Date() },
    });
    return { ok: true };
  }

  // ---------- housekeeping ----------

  /** Expired holds, payments that need a second look, and seats not yet confirmed. */
  async sweep(now = new Date()) {
    const due = await this.prisma.order.findMany({
      where: {
        OR: [
          { status: 'PENDING', expiresAt: { lte: now } },
          { status: 'PAID', enrollmentConfirmedAt: null },
        ],
      },
      select: { id: true },
      take: 50,
    });
    for (const o of due) {
      await this.reconcile(o.id).catch((err) =>
        this.logger.error({ err, orderId: o.id }, 'reconcile failed'),
      );
    }
    return due.length;
  }
}
