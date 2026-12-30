import { ServiceUnavailableException } from '@nestjs/common';
import type { ChildLookup } from '@masaqy/contracts';
import type { LmsConfig } from './config';

export const IDENTITY_CLIENT = Symbol('IDENTITY_CLIENT');

/**
 * Reads children's names and current consents from identity (ADR 0015). Consent lives only in
 * identity; this service asks every time it matters and never keeps a copy, so a parent's change
 * takes effect at once. Any failure throws: callers fail closed (nothing is published).
 */
export interface IdentityClient {
  lookup(childIds: string[]): Promise<Map<string, ChildLookup>>;
}

export function httpIdentityClient(config: LmsConfig): IdentityClient {
  return {
    async lookup(childIds) {
      const ids = [...new Set(childIds)];
      if (!ids.length) return new Map();
      const out = new Map<string, ChildLookup>();
      for (let i = 0; i < ids.length; i += 200) {
        const res = await fetch(`${config.IDENTITY_URL}/internal/children/lookup`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-internal-key': config.INTERNAL_API_KEY,
          },
          body: JSON.stringify({ ids: ids.slice(i, i + 200) }),
          signal: AbortSignal.timeout(3000),
        }).catch(() => null);
        if (!res?.ok)
          throw new ServiceUnavailableException('Child details are unavailable right now.');
        for (const c of (await res.json()) as ChildLookup[]) out.set(c.id, c);
      }
      return out;
    },
  };
}
