// A photo of one of the signed-in child's projects. The service checks the owner.
import { cookies } from 'next/headers';
import { proxyLessonFile } from '@/lib/file-proxy';
import { KIDS_ACCESS_COOKIE } from '@/lib/session-cookies';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const token = (await cookies()).get(KIDS_ACCESS_COOKIE)?.value;
  return proxyLessonFile(`/learn/project-images/${id}`, token, req);
}
