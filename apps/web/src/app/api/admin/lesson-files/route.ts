// Uploads a lesson file (up to 200 MB). Too big for a server action, so the browser posts the
// multipart body here and it is streamed to the gateway unchanged. Same-origin only.
import { cookies } from 'next/headers';
import { LESSON_FILE_MAX_BYTES } from '@masaqy/contracts';
import { ACCESS_COOKIE } from '@/lib/session-cookies';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';

export async function POST(req: Request) {
  // a cross-site form cannot post here with our cookie (CSRF)
  const origin = req.headers.get('origin');
  const host = req.headers.get('host');
  if (!origin || !host || new URL(origin).host !== host)
    return Response.json({ detail: 'Forbidden' }, { status: 403 });

  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return Response.json({ detail: 'Sign in again.' }, { status: 401 });

  const type = req.headers.get('content-type') ?? '';
  const length = Number(req.headers.get('content-length') ?? 0);
  if (!type.startsWith('multipart/form-data') || !length || !req.body) {
    return Response.json({ detail: 'Choose a file to upload.' }, { status: 400 });
  }
  if (length > LESSON_FILE_MAX_BYTES + 1_000_000) {
    return Response.json({ detail: 'The file is larger than 200 MB.' }, { status: 413 });
  }

  const upstream = await fetch(`${GATEWAY_URL}/api/v1/admin/catalog/lesson-files`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': type,
      'content-length': String(length),
    },
    body: req.body,
    // streaming a request body needs half duplex in Node's fetch
    duplex: 'half',
  } as RequestInit & { duplex: 'half' }).catch(() => null);
  if (!upstream) return Response.json({ detail: 'The service is unavailable.' }, { status: 503 });
  const body = await upstream.text();
  return new Response(body, {
    status: upstream.status,
    headers: { 'content-type': 'application/json' },
  });
}
