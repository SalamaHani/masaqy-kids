// The parent's own view of the photo they added for a child's coloring books.
import { cookies } from 'next/headers';
import { proxyLessonFile } from '@/lib/file-proxy';
import { UUID } from '@/lib/play-proxy';
import { ACCESS_COOKIE } from '@/lib/session-cookies';

export async function GET(req: Request, { params }: { params: Promise<{ childId: string }> }) {
  const { childId } = await params;
  if (!UUID.test(childId)) return new Response(null, { status: 404 });
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  return proxyLessonFile(`/activity-log/faces/${childId}/image`, token, req, { ranges: false });
}
