// The parent's photo of a child for the coloring books: upload (multipart, up to 5 MB) or delete.
// Same-origin only; the activities service checks that this is the parent's own child.
import { cookies } from 'next/headers';
import { FACE_PHOTO_MAX_BYTES } from '@masaqy/contracts';
import { UUID } from '@/lib/play-proxy';
import { ACCESS_COOKIE } from '@/lib/session-cookies';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';
type Ctx = { params: Promise<{ childId: string }> };

async function guard(req: Request, childId: string): Promise<Response | string> {
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!origin || !host || new URL(origin).host !== host)
    return Response.json({ detail: 'Forbidden' }, { status: 403 });
  if (!UUID.test(childId)) return Response.json({ detail: 'Not found' }, { status: 404 });
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return Response.json({ detail: 'Sign in again.' }, { status: 401 });
  return token;
}

const relay = async (upstream: Response | null) => {
  if (!upstream) return Response.json({ detail: 'The service is unavailable.' }, { status: 503 });
  if (upstream.status === 204) return new Response(null, { status: 204 });
  return new Response(await upstream.text(), {
    status: upstream.status,
    headers: { 'content-type': 'application/json' },
  });
};

export async function PUT(req: Request, { params }: Ctx) {
  const { childId } = await params;
  const token = await guard(req, childId);
  if (typeof token !== 'string') return token;
  const type = req.headers.get('content-type') ?? '';
  if (!type.startsWith('multipart/form-data'))
    return Response.json({ detail: 'Choose a photo.' }, { status: 400 });
  const body = await req.arrayBuffer();
  if (!body.byteLength || body.byteLength > FACE_PHOTO_MAX_BYTES + 10_000)
    return Response.json({ detail: 'The photo is too large.' }, { status: 413 });
  return relay(
    await fetch(`${GATEWAY_URL}/api/v1/activity-log/faces/${childId}`, {
      method: 'PUT',
      headers: { authorization: `Bearer ${token}`, 'content-type': type },
      body,
      cache: 'no-store',
    }).catch(() => null),
  );
}

export async function DELETE(req: Request, { params }: Ctx) {
  const { childId } = await params;
  const token = await guard(req, childId);
  if (typeof token !== 'string') return token;
  return relay(
    await fetch(`${GATEWAY_URL}/api/v1/activity-log/faces/${childId}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${token}` },
      cache: 'no-store',
    }).catch(() => null),
  );
}
