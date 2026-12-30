import type { ChildLookup, MembershipLookup } from '@masaqy/contracts';
import { INTERNAL_KEY_HEADER } from '@masaqy/nest-common';
import type { ActivitiesConfig } from './config';

/** Reads from neighbour services over /internal/* (ADR 0015). Never cached: always current. */
export interface Peers {
  /** a child's parent and birth year, or null if there is no such child */
  child(id: string): Promise<ChildLookup | null>;
  /** whether the child has a place in a group (ACTIVE or COMPLETED enrollment) */
  isMember(childId: string): Promise<boolean>;
}

export const PEERS = Symbol('PEERS');

export function httpPeers(config: ActivitiesConfig): Peers {
  const post = async <T>(base: string, path: string, body: unknown): Promise<T> => {
    const res = await fetch(new URL(path, base), {
      method: 'POST',
      headers: {
        [INTERNAL_KEY_HEADER]: config.INTERNAL_API_KEY,
        'content-type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) throw new Error(`${path} answered ${res.status}`);
    return (await res.json()) as T;
  };
  return {
    child: async (id) =>
      (
        await post<ChildLookup[]>(config.IDENTITY_URL, '/internal/children/lookup', { ids: [id] })
      )[0] ?? null,
    isMember: async (childId) =>
      (
        await post<MembershipLookup>(config.LMS_URL, '/internal/children/membership', {
          ids: [childId],
        })
      ).members.includes(childId),
  };
}
