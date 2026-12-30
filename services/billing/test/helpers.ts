import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import {
  ALL_PERMISSIONS,
  JWT_AUDIENCE,
  JWT_ISSUER,
  type ChildLookup,
  type Permission,
  type Role,
  type SeatHold,
} from '@masaqy/contracts';
import { configureApp } from '@masaqy/nest-common';
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type KeyLike } from 'jose';
import { createAppModule } from '../src/app.module';
import { loadBillingConfig } from '../src/config';
import { MoyasarError, type MoyasarClient, type MoyasarInvoice } from '../src/moyasar';
import { PeerConflict, type Peers, type ReserveInput } from '../src/peers';

let privateKey: KeyLike;

/** An in-memory Moyasar: tests pay, fail or expire invoices, and see refunds. */
export class FakeMoyasar implements MoyasarClient {
  invoices = new Map<string, MoyasarInvoice & { description: string }>();
  refunds: string[] = [];
  failNextCreate = false;

  async createInvoice(input: Parameters<MoyasarClient['createInvoice']>[0]) {
    if (this.failNextCreate) {
      this.failNextCreate = false;
      throw new MoyasarError('down', 500);
    }
    const id = randomUUID();
    const inv = {
      id,
      status: 'initiated' as const,
      amount: input.amount,
      currency: input.currency,
      url: `https://checkout.test/invoices/${id}`,
      payments: [],
      description: input.description,
    };
    this.invoices.set(id, inv);
    return structuredClone(inv);
  }
  async getInvoice(id: string) {
    const inv = this.invoices.get(id);
    if (!inv) throw new MoyasarError('not found', 404);
    return structuredClone(inv);
  }
  async cancelInvoice(id: string) {
    const inv = this.invoices.get(id)!;
    if (inv.status === 'initiated') inv.status = 'canceled';
    return structuredClone(inv);
  }
  async refundPayment(paymentId: string) {
    this.refunds.push(paymentId);
    for (const inv of this.invoices.values())
      if (inv.payments?.some((p) => p.id === paymentId)) inv.status = 'refunded';
    return { id: paymentId, status: 'refunded', amount: 0, currency: 'SAR' };
  }
  /** the payer pays on the hosted page */
  pay(invoiceId: string, amount?: number) {
    const inv = this.invoices.get(invoiceId)!;
    inv.status = 'paid';
    if (amount !== undefined) inv.amount = amount;
    inv.payments = [
      { id: randomUUID(), status: 'paid', amount: inv.amount, currency: 'SAR', invoice_id: inv.id },
    ];
    return inv.payments[0]!.id;
  }
}

/** Fake identity + course service: children, prices, and the seat state per enrollment. */
export class FakePeers implements Peers {
  children = new Map<string, ChildLookup>();
  seats = new Map<string, { status: 'PENDING' | 'ACTIVE' | 'CANCELLED'; orderId: string }>();
  priceHalalas = 45050;
  nextReserveConflict: string | null = null;
  seatGone = false;

  addChild(parentId: string, name = 'ليان', age = 9) {
    const id = randomUUID();
    this.children.set(id, {
      id,
      parentId,
      displayName: name,
      birthYear: new Date().getFullYear() - age,
      certificateName: name,
      consents: { PUBLISH_NAME: false, PUBLISH_IMAGE: false, PUBLISH_VOICE: false, PUBLISH_WORK: false },
    });
    return id;
  }
  async child(id: string) {
    return this.children.get(id) ?? null;
  }
  async reserve(input: ReserveInput): Promise<SeatHold> {
    if (this.nextReserveConflict) {
      const code = this.nextReserveConflict;
      this.nextReserveConflict = null;
      throw new PeerConflict(code);
    }
    const enrollmentId = randomUUID();
    this.seats.set(enrollmentId, { status: 'PENDING', orderId: input.orderId });
    return {
      enrollmentId,
      holdExpiresAt: new Date(Date.now() + input.holdMinutes * 60_000).toISOString(),
      priceHalalas: this.priceHalalas,
      courseName: { ar: 'روبوت المشي', en: 'Walking robot' },
      programName: { ar: 'مدرسة الروبوتات الذكية', en: 'Smart Robotics School' },
      courseSlug: 'walking-robot',
      startsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    };
  }
  async confirm(enrollmentId: string, orderId: string) {
    const s = this.seats.get(enrollmentId)!;
    if (s.orderId !== orderId) throw new Error('wrong order');
    if (s.status === 'CANCELLED' && this.seatGone) throw new PeerConflict('SEAT_GONE');
    s.status = 'ACTIVE';
  }
  async release(enrollmentId: string) {
    this.seats.get(enrollmentId)!.status = 'CANCELLED';
  }
}

export async function bootApp(
  moyasar: FakeMoyasar,
  peers: FakePeers,
): Promise<INestApplication> {
  const kp = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
  privateKey = kp.privateKey;
  const jwk = { ...(await exportJWK(kp.publicKey)), kid: 'test', alg: 'EdDSA' };
  const moduleRef = await Test.createTestingModule({
    imports: [
      createAppModule(loadBillingConfig(), {
        tokenKeys: createLocalJWKSet({ keys: [jwk] }),
        moyasar,
        peers,
      }),
    ],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  app.set('trust proxy', 1);
  configureApp(app);
  await app.init();
  return app;
}

export function tokenFor(
  who: { roles?: Role[]; perms?: Permission[]; scope?: 'user' | 'child'; sub?: string } = {},
): Promise<string> {
  return new SignJWT({
    roles: who.roles ?? ['PARENT'],
    perms: who.perms ?? [],
    sid: randomUUID(),
    scope: who.scope ?? 'user',
  })
    .setProtectedHeader({ alg: 'EdDSA', kid: 'test', typ: 'at+jwt' })
    .setSubject(who.sub ?? randomUUID())
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(privateKey);
}

export const adminToken = () => tokenFor({ roles: ['ADMIN'], perms: ALL_PERMISSIONS });
