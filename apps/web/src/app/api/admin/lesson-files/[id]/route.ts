// Staff preview of a lesson file. The service checks the lessons.manage permission.
import { cookies } from 'next/headers';
import { proxyLessonFile } from '@/lib/file-proxy';
import { ACCESS_COOKIE } from '@/lib/session-cookies';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  return proxyLessonFile(`/admin/catalog/lesson-files/${id}/content`, token, req);
}
