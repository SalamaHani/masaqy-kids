import 'server-only';
import { cookies } from 'next/headers';
import { KIDS_ACCESS_COOKIE } from '@/lib/session-cookies';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A cross-site page cannot post here with the child's cookie (CSRF). */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  return !!origin && !!host && new URL(origin).host === host;
}

/**
 * Passes a child's JSON or multipart request to the gateway unchanged (the Smart Center player
 * saves a canvas picture, too big for a server action), with the token from the kids cookie.
 */
export async function forwardAsChild(
  req: Request,
  path: string,
  opts: { method: 'POST' | 'PUT'; maxBytes: number; multipart?: boolean },
): Promise<Response> {
  if (!sameOrigin(req)) return Response.json({ detail: 'Forbidden' }, { status: 403 });
  const token = (await cookies()).get(KIDS_ACCESS_COOKIE)?.value;
  if (!token) return Response.json({ detail: 'Sign in again.' }, { status: 401 });
  const type = req.headers.get('content-type') ?? '';
  const ok = opts.multipart
    ? type.startsWith('multipart/form-data')
    : type.startsWith('application/json');
  if (!ok || !req.body) return Response.json({ detail: 'Bad request' }, { status: 400 });
  const body = await req.arrayBuffer();
  if (!body.byteLength || body.byteLength > opts.maxBytes)
    return Response.json({ detail: 'Too large' }, { status: 413 });
  const upstream = await fetch(`${GATEWAY_URL}/api/v1${path}`, {
    method: opts.method,
    headers: { authorization: `Bearer ${token}`, 'content-type': type },
    body,
    cache: 'no-store',
  }).catch(() => null);
  if (!upstream) return Response.json({ detail: 'The service is unavailable.' }, { status: 503 });
  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: { 'content-type': 'application/json' },
  });
}

/**
 * A child's small JSON call (read, create, rename, delete) passed to the gateway with the token
 * from the kids cookie. Anything but GET must come from our own pages (CSRF).
 */
export async function childJson(
  req: Request,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  maxBytes = 20_000,
): Promise<Response> {
  if (method !== 'GET' && !sameOrigin(req))
    return Response.json({ detail: 'Forbidden' }, { status: 403 });
  const token = (await cookies()).get(KIDS_ACCESS_COOKIE)?.value;
  if (!token) return Response.json({ detail: 'Sign in again.' }, { status: 401 });
  let body: string | undefined;
  if (method === 'POST' || method === 'PATCH') {
    body = await req.text();
    if (body.length > maxBytes) return Response.json({ detail: 'Too large' }, { status: 413 });
  }
  const upstream = await fetch(`${GATEWAY_URL}/api/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: body || (method === 'POST' || method === 'PATCH' ? '{}' : undefined),
    cache: 'no-store',
  }).catch(() => null);
  if (!upstream) return Response.json({ detail: 'The service is unavailable.' }, { status: 503 });
  if (upstream.status === 204) return new Response(null, { status: 204 });
  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: { 'content-type': 'application/json' },
  });
}
