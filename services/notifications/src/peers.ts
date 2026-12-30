import { INTERNAL_KEY_HEADER } from '@masaqy/nest-common';
import type { UpcomingSession, UserContact } from '@masaqy/contracts';
import type { NotificationsConfig } from './config';

/** Reads from neighbour services over /internal/* (ADR 0015). */
export interface Peers {
  /** addresses and languages of users (missing ids are left out) */
  users(ids: string[]): Promise<UserContact[]>;
  /** sessions starting in [from, to) with their attendees */
  upcomingSessions(from: Date, to: Date): Promise<UpcomingSession[]>;
}

export const PEERS = Symbol('PEERS');

export function httpPeers(config: NotificationsConfig): Peers {
  const headers = { [INTERNAL_KEY_HEADER]: config.INTERNAL_API_KEY };
  const call = async <T>(base: string, path: string, init: RequestInit = {}): Promise<T> => {
    const res = await fetch(new URL(path, base), {
      ...init,
      headers: { ...headers, 'content-type': 'application/json', ...init.headers },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`${path} answered ${res.status}`);
    return (await res.json()) as T;
  };
  return {
    users: async (ids) => {
      const out: UserContact[] = [];
      for (let i = 0; i < ids.length; i += 200)
        out.push(
          ...(await call<UserContact[]>(config.IDENTITY_URL, '/internal/users/lookup', {
            method: 'POST',
            body: JSON.stringify({ ids: ids.slice(i, i + 200) }),
          })),
        );
      return out;
    },
    upcomingSessions: (from, to) =>
      call<UpcomingSession[]>(
        config.LMS_URL,
        `/internal/sessions/upcoming?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
      ),
  };
}
