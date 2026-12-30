'use server';

import { redirect } from 'next/navigation';
import { isLocale, type Locale } from '@/lib/i18n';
import type { AttemptResult } from '@masaqy/contracts';
import { asChild } from '@/lib/session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** "I finished this lesson": marks it done and moves on to the next one. */
export async function completeLessonAction(fd: FormData): Promise<void> {
  const raw = String(fd.get('lang') ?? '');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  const lessonId = String(fd.get('lessonId') ?? '');
  const slug = String(fd.get('slug') ?? '');
  if (!UUID.test(lessonId) || !SLUG.test(slug)) redirect(`/${lang}/kids`);

  const res = await asChild<{ nextLessonId: string | null }>(
    `/learn/lessons/${lessonId}/complete`,
    {
      method: 'POST',
    },
  );
  if (!res.ok) redirect(`/${lang}/kids/learn/${slug}/${lessonId}`);
  redirect(
    res.data.nextLessonId
      ? `/${lang}/kids/learn/${slug}/${res.data.nextLessonId}`
      : `/${lang}/kids/learn/${slug}?finished=1`,
  );
}

export type QuizActionState =
  | { status: 'idle' }
  | { status: 'graded'; result: AttemptResult }
  | { status: 'error'; code: 'NO_ATTEMPTS' | 'GENERIC' };

/** Sends the quiz answers; the service grades them and answers with the result. */
export async function submitQuizAction(_: QuizActionState, fd: FormData): Promise<QuizActionState> {
  const lessonId = String(fd.get('lessonId') ?? '');
  if (!UUID.test(lessonId)) return { status: 'error', code: 'GENERIC' };
  let answers: unknown;
  try {
    answers = JSON.parse(String(fd.get('answers') ?? '{}'));
  } catch {
    return { status: 'error', code: 'GENERIC' };
  }
  const res = await asChild<AttemptResult>(`/learn/lessons/${lessonId}/quiz/attempts`, {
    body: { answers },
  });
  if (!res.ok) return { status: 'error', code: res.status === 409 ? 'NO_ATTEMPTS' : 'GENERIC' };
  return { status: 'graded', result: res.data };
}

export type SubmitState = { status: 'idle' | 'sent' | 'locked' | 'error' };

/** Hands in (or updates, until it is reviewed) the child's work on an assignment. */
export async function submitAssignmentAction(_: SubmitState, fd: FormData): Promise<SubmitState> {
  const id = String(fd.get('assignmentId') ?? '');
  if (!UUID.test(id)) return { status: 'error' };
  const fileIds = fd
    .getAll('fileIds')
    .map(String)
    .filter((v) => UUID.test(v));
  const res = await asChild(`/learn/assignments/${id}/submission`, {
    method: 'PUT',
    body: { text: String(fd.get('text') ?? '').trim(), fileIds },
  });
  if (!res.ok) return { status: res.status === 409 ? 'locked' : 'error' };
  return { status: 'sent' };
}

export type ProjectState = { status: 'idle' | 'sent' | 'error' | 'tooMany' };

/** Sends a new project (title, field, words and the uploaded photos) for staff review. */
export async function submitProjectAction(_: ProjectState, fd: FormData): Promise<ProjectState> {
  const imageIds = fd
    .getAll('imageIds')
    .map(String)
    .filter((v) => UUID.test(v));
  if (!imageIds.length) return { status: 'error' };
  const res = await asChild('/learn/projects', {
    method: 'POST',
    body: {
      category: String(fd.get('category') ?? ''),
      title: String(fd.get('title') ?? '').trim(),
      description: String(fd.get('description') ?? '').trim(),
      showName: fd.get('showName') === 'on',
      imageIds,
    },
  });
  if (!res.ok) return { status: res.status === 409 ? 'tooMany' : 'error' };
  return { status: 'sent' };
}
