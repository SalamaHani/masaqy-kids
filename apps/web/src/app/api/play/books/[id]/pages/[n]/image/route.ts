// A page picture of the child's own book (?colored=1 for their coloured version, ?download=1).
import { cookies } from 'next/headers';
import { proxyLessonFile } from '@/lib/file-proxy';
import { UUID } from '@/lib/play-proxy';
import { KIDS_ACCESS_COOKIE } from '@/lib/session-cookies';

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string; n: string }> },
) {
  const { id, n } = await params;
  if (!UUID.test(id) || !/^[1-7]$/.test(n)) return new Response(null, { status: 404 });
  const q = new URL(req.url).searchParams;
  const query = new URLSearchParams();
  if (q.get('colored') === '1') query.set('colored', '1');
  if (q.get('download') === '1') query.set('download', '1');
  const token = (await cookies()).get(KIDS_ACCESS_COOKIE)?.value;
  const suffix = query.size ? `?${query}` : '';
  return proxyLessonFile(`/play/books/${id}/pages/${n}/image${suffix}`, token, req, {
    ranges: false,
  });
}
