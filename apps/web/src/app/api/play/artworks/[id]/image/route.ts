// A child's own saved picture, shown in "My work".
import { cookies } from 'next/headers';
import { proxyLessonFile } from '@/lib/file-proxy';
import { UUID } from '@/lib/play-proxy';
import { KIDS_ACCESS_COOKIE } from '@/lib/session-cookies';

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const token = (await cookies()).get(KIDS_ACCESS_COOKIE)?.value;
  return proxyLessonFile(`/play/artworks/${id}/image`, token, req);
}
