import { ServiceUnavailableException } from '@nestjs/common';
import type { ChildLookup, SeatHold } from '@masaqy/contracts';
import { INTERNAL_KEY_HEADER } from '@masaqy/nest-common';
import type { BillingConfig } from './config';

/**
 * The other services billing talks to over /internal/* (never through the gateway):
 * identity for the child (owner, name, birth year), catalog-lms for seats (ADR 0016).
 */
export const PEERS = Symbol('PEERS');

/** A refusal from the course service with its reason code (FULL, AGE, SEAT_GONE...). */
export class PeerConflict extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

export interface ReserveInput {
  orderId: string;
  cohortId: string;
  childId: string;
  parentId: string;
  childName: string;
  childAge: number;
  holdMinutes: number;
}

export interface Peers {
  child(childId: string): Promise<ChildLookup | null>;
  reserve(input: ReserveInput): Promise<SeatHold>;
  confirm(enrollmentId: string, orderId: string): Promise<void>;
  release(enrollmentId: string, orderId: string): Promise<void>;
}

export function httpPeers(config: BillingConfig): Peers {
  async function call<T>(url: string, body: unknown): Promise<T> {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', [INTERNAL_KEY_HEADER]: config.INTERNAL_API_KEY },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(5000),
    }).catch(() => null);
    if (!res) throw new ServiceUnavailableException('A required service is unavailable.');
    if (res.status === 409) {
      const j = (await res.json().catch(() => ({}))) as { code?: string };
      throw new PeerConflict(j.code ?? 'CONFLICT');
    }
    if (!res.ok) throw new ServiceUnavailableException(`A required service answered ${res.status}.`);
    return (await res.json()) as T;
  }
  const lms = (path: string) => `${config.LMS_URL}/internal/enrollments${path}`;

  return {
    async child(childId) {
      const rows = await call<ChildLookup[]>(`${config.IDENTITY_URL}/internal/children/lookup`, {
        ids: [childId],
      });
      return rows[0] ?? null;
    },
    reserve: (input) => call<SeatHold>(lms('/reserve'), input),
    confirm: async (enrollmentId, orderId) => {
      await call(lms(`/${enrollmentId}/confirm`), { orderId });
    },
    release: async (enrollmentId, orderId) => {
      await call(lms(`/${enrollmentId}/release`), { orderId });
    },
  };
}
