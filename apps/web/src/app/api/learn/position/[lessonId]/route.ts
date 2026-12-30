// Saves where the signed-in child stopped a lesson video. Called by the video player only.
import { cookies } from 'next/headers';
import { KIDS_ACCESS_COOKIE } from '@/lib/session-cookies';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function POST(req: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  if (!UUID.test(lessonId)) return new Response(null, { status: 404 });
  // same-origin only (the child's cookie must not be usable from another site)
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!origin || !host || new URL(origin).host !== host) return new Response(null, { status: 403 });

  const token = (await cookies()).get(KIDS_ACCESS_COOKIE)?.value;
  if (!token) return new Response(null, { status: 401 });
  const body = (await req.json().catch(() => null)) as { positionSec?: unknown } | null;
  const positionSec = Math.floor(Number(body?.positionSec));
  if (!Number.isFinite(positionSec) || positionSec < 0) return new Response(null, { status: 400 });

  const res = await fetch(`${GATEWAY_URL}/api/v1/learn/lessons/${lessonId}/position`, {
    method: 'PUT',
    headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
    body: JSON.stringify({ positionSec }),
    cache: 'no-store',
  }).catch(() => null);
  return new Response(null, { status: res?.ok ? 204 : (res?.status ?? 503) });
}
