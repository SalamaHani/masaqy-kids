// A lesson's file (video, PDF, image, audio) for the signed-in child. The service checks enrollment.
import { cookies } from 'next/headers';
import { proxyLessonFile } from '@/lib/file-proxy';
import { KIDS_ACCESS_COOKIE } from '@/lib/session-cookies';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function GET(req: Request, { params }: { params: Promise<{ lessonId: string }> }) {
  const { lessonId } = await params;
  if (!UUID.test(lessonId)) return new Response(null, { status: 404 });
  const token = (await cookies()).get(KIDS_ACCESS_COOKIE)?.value;
  return proxyLessonFile(`/learn/lessons/${lessonId}/file`, token, req);
}
