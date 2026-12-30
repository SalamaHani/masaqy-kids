import 'server-only';
import { headers } from 'next/headers';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';

export interface Problem {
  status: number;
  title?: string;
  detail?: string;
  code?: string;
  errors?: string[];
}

export type GatewayResult<T> =
  { ok: true; status: number; data: T } | { ok: false; status: number; problem: Problem };

/**
 * The visitor's IP, as appended by OUR edge (load balancer / ingress) to X-Forwarded-For.
 * We take the right-most entry: anything to its left was written by the client and can be forged.
 */
async function clientIp(): Promise<string | undefined> {
  const h = await headers();
  const chain = h.get('x-forwarded-for');
  if (chain) return chain.split(',').pop()!.trim() || undefined;
  return h.get('x-real-ip') ?? undefined;
}

/** Server-side call to the API gateway. Never runs in the browser. */
export async function callGateway<T>(
  path: string,
  init: { method?: string; body?: unknown; token?: string } = {},
): Promise<GatewayResult<T>> {
  const h: Record<string, string> = { accept: 'application/json' };
  if (init.body !== undefined) h['content-type'] = 'application/json';
  if (init.token) h.authorization = `Bearer ${init.token}`;
  const ip = await clientIp();
  if (ip) h['x-forwarded-for'] = ip;

  let res: Response;
  try {
    res = await fetch(`${GATEWAY_URL}/api/v1${path}`, {
      method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
      headers: h,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, status: 503, problem: { status: 503, code: 'UNAVAILABLE' } };
  }

  const text = await res.text();
  const json = text ? (JSON.parse(text) as unknown) : undefined;
  if (res.ok) return { ok: true, status: res.status, data: json as T };
  return { ok: false, status: res.status, problem: (json as Problem) ?? { status: res.status } };
}
