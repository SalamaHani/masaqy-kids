import 'server-only';
import { LESSON_FILE_KINDS } from '@masaqy/contracts';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';
const ALLOWED_TYPES = new Set(Object.keys(LESSON_FILE_KINDS));

/**
 * Streams a private lesson file from the gateway to the browser, with the caller's token.
 * Passes a single byte range through, so videos can seek. Only known file types get through.
 * `ranges: false` is for files whose service always sends the whole file (coloring book pages
 * and PDFs): no range is asked for or offered, so browsers never try a split download.
 */
export async function proxyLessonFile(
  path: string,
  token: string | undefined,
  req: Request,
  opts: { ranges?: boolean } = {},
): Promise<Response> {
  if (!token) return new Response(null, { status: 401 });
  return forward(path, { authorization: `Bearer ${token}` }, req, opts.ranges ?? true);
}

/** The same, for files anyone may see (the public projects gallery). */
export function proxyPublicFile(path: string, req: Request): Promise<Response> {
  return forward(path, {}, req);
}

const PASS_STATUS = new Set([401, 403, 404, 410, 416, 503]);

async function forward(
  path: string,
  headers: Record<string, string>,
  req: Request,
  ranges = true,
): Promise<Response> {
  const range = ranges ? req.headers.get('range') : null;
  if (range && /^bytes=\d{0,15}-\d{0,15}$/.test(range)) headers.range = range;

  const upstream = await fetch(`${GATEWAY_URL}/api/v1${path}`, {
    headers,
    cache: 'no-store',
  }).catch(() => null);
  if (!upstream) return new Response(null, { status: 502 });
  if (!upstream.ok || !upstream.body)
    return new Response(null, { status: PASS_STATUS.has(upstream.status) ? upstream.status : 502 });

  const type = upstream.headers.get('content-type') ?? '';
  if (!ALLOWED_TYPES.has(type)) return new Response(null, { status: 502 });

  const out = new Headers({
    'content-type': type,
    'accept-ranges': ranges ? 'bytes' : 'none',
    'cache-control': 'private, no-store',
    // only PDF, images, video and audio pass the type check above, and nosniff stops the
    // browser from treating them as anything else (no HTML, no scripts on our origin)
    'x-content-type-options': 'nosniff',
  });
  for (const h of ['content-length', 'content-range', 'content-disposition']) {
    const v = upstream.headers.get(h);
    if (v) out.set(h, v);
  }
  return new Response(upstream.body, { status: upstream.status, headers: out });
}
