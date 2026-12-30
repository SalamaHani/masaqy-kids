// A parent views or downloads (?download=1) one of their children's saved works (§5.2).
import { cookies } from 'next/headers';
import { proxyLessonFile } from '@/lib/file-proxy';
import { UUID } from '@/lib/play-proxy';
import { ACCESS_COOKIE } from '@/lib/session-cookies';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const download = new URL(req.url).searchParams.get('download') === '1';
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  return proxyLessonFile(
    `/activity-log/artworks/${id}/image${download ? '?download=1' : ''}`,
    token,
    req,
  );
}
