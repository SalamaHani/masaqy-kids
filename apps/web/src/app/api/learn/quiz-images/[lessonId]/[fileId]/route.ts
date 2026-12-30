// The picture of an image question, for a child who may take that quiz.
import { cookies } from 'next/headers';
import { proxyLessonFile } from '@/lib/file-proxy';
import { KIDS_ACCESS_COOKIE } from '@/lib/session-cookies';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export async function GET(
  req: Request,
  { params }: { params: Promise<{ lessonId: string; fileId: string }> },
) {
  const { lessonId, fileId } = await params;
  if (!UUID.test(lessonId) || !UUID.test(fileId)) return new Response(null, { status: 404 });
  const token = (await cookies()).get(KIDS_ACCESS_COOKIE)?.value;
  return proxyLessonFile(`/learn/lessons/${lessonId}/quiz/images/${fileId}`, token, req);
}
