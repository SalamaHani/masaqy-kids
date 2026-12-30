'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { CourseModule } from '@masaqy/contracts';
import { getDictionary, isLocale, type Dictionary, type Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import type { AdminState } from './actions';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};

async function ctx(fd: FormData): Promise<{ lang: Locale; t: Dictionary['admin'] }> {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  return { lang, t: (await getDictionary(lang)).admin };
}

function failed(
  t: Dictionary['admin'],
  res: { status: number; problem: { errors?: string[]; detail?: string } },
  conflict?: string,
): AdminState {
  if (res.status === 409 && conflict) return { status: 'error', message: conflict };
  return {
    status: 'error',
    message: t.common.error,
    errors: res.problem.errors ?? (res.problem.detail ? [res.problem.detail] : undefined),
  };
}

const outlinePath = (lang: Locale, courseId: string) =>
  `/${lang}/admin/courses/${courseId}/lessons`;

// ---------- modules ----------

export async function saveModuleAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const courseId = str(fd, 'courseId');
  const id = str(fd, 'id');
  if (!UUID.test(courseId) || (id && !UUID.test(id)))
    return { status: 'error', message: t.common.error };
  const body = {
    title: { ar: str(fd, 'titleAr'), en: str(fd, 'titleEn') },
    summary: { ar: str(fd, 'summaryAr'), en: str(fd, 'summaryEn') },
  };
  const res = id
    ? await asStaff(`/admin/catalog/modules/${id}`, { method: 'PUT', body })
    : await asStaff(`/admin/catalog/courses/${courseId}/modules`, { body });
  if (!res.ok) return failed(t, res);
  revalidatePath(outlinePath(lang, courseId));
  return { status: 'success', message: t.common.saved };
}

export async function deleteModuleAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const courseId = str(fd, 'courseId');
  const id = str(fd, 'id');
  if (!UUID.test(courseId) || !UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/modules/${id}`, { method: 'DELETE' });
  if (!res.ok) return failed(t, res, t.lessons.moduleHasLessons);
  revalidatePath(outlinePath(lang, courseId));
  return { status: 'success', message: t.common.saved };
}

/** Moves a module or a lesson one place up or down by sending the full new order. */
export async function moveAction(fd: FormData): Promise<void> {
  const { lang } = await ctx(fd);
  const courseId = str(fd, 'courseId');
  const id = str(fd, 'id');
  const kind = str(fd, 'kind') === 'lesson' ? 'lesson' : 'module';
  const step = str(fd, 'dir') === 'up' ? -1 : 1;
  if (!UUID.test(courseId) || !UUID.test(id)) redirect(`/${lang}/admin/courses`);
  const outline = await asStaff<{ modules: CourseModule[] }>(
    `/admin/catalog/courses/${courseId}/outline`,
  );
  if (outline.ok) {
    const swap = (ids: string[]) => {
      const i = ids.indexOf(id);
      const j = i + step;
      if (i < 0 || j < 0 || j >= ids.length) return null;
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
      return ids;
    };
    if (kind === 'module') {
      const ids = swap(outline.data.modules.map((m) => m.id));
      if (ids) await asStaff(`/admin/catalog/courses/${courseId}/modules/order`, { body: { ids } });
    } else {
      const m = outline.data.modules.find((x) => x.lessons.some((l) => l.id === id));
      const ids = m ? swap(m.lessons.map((l) => l.id)) : null;
      if (m && ids)
        await asStaff(`/admin/catalog/modules/${m.id}/lessons/order`, { body: { ids } });
    }
  }
  revalidatePath(outlinePath(lang, courseId));
  redirect(outlinePath(lang, courseId));
}

// ---------- lessons ----------

export async function saveLessonAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  const moduleId = str(fd, 'moduleId');
  const courseId = str(fd, 'courseId');
  if ((id && !UUID.test(id)) || !UUID.test(moduleId) || !UUID.test(courseId))
    return { status: 'error', message: t.common.error };
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(str(fd, 'payload')) as Record<string, unknown>;
  } catch {
    return { status: 'error', message: t.common.error };
  }
  const res = id
    ? await asStaff<{ id: string }>(`/admin/catalog/lessons/${id}`, {
        method: 'PUT',
        body: { ...body, moduleId },
      })
    : await asStaff<{ id: string }>(`/admin/catalog/modules/${moduleId}/lessons`, { body });
  if (!res.ok) return failed(t, res);
  revalidatePath(outlinePath(lang, courseId));
  if (!id) redirect(`/${lang}/admin/lessons/${res.data.id}?created=1`);
  revalidatePath(`/${lang}/admin/lessons/${id}`);
  return { status: 'success', message: t.common.saved };
}

export async function deleteLessonAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  const courseId = str(fd, 'courseId');
  if (!UUID.test(id) || !UUID.test(courseId)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/lessons/${id}`, { method: 'DELETE' });
  if (!res.ok) return failed(t, res, t.lessons.lessonStarted);
  redirect(outlinePath(lang, courseId));
}

// ---------- enrollments ----------

/** The child's name and parent are re-read from identity here, never taken from the form. */
export async function enrollChildAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const cohortId = str(fd, 'cohortId');
  const parentId = str(fd, 'parentId');
  const childId = str(fd, 'childId');
  if (![cohortId, parentId, childId].every((v) => UUID.test(v)))
    return { status: 'error', message: t.common.error };
  const kids = await asStaff<{ id: string; displayName: string }[]>(
    `/admin/users/${parentId}/children`,
  );
  const child = kids.ok ? kids.data.find((c) => c.id === childId) : undefined;
  if (!child) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/cohorts/${cohortId}/enrollments`, {
    body: { childId, parentId, childName: child.displayName },
  });
  if (!res.ok) {
    const detail = res.problem.detail ?? '';
    return failed(t, res, /full/i.test(detail) ? t.enrollments.full : t.enrollments.already);
  }
  revalidatePath(`/${lang}/admin/cohorts/${cohortId}`);
  redirect(`/${lang}/admin/cohorts/${cohortId}?enrolled=1#enrollments`);
}

export async function cancelEnrollmentAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const cohortId = str(fd, 'cohortId');
  const id = str(fd, 'id');
  if (!UUID.test(cohortId) || !UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/enrollments/${id}/cancel`, { method: 'POST' });
  // a place paid online is cancelled by refunding the order (admin → payments)
  if (!res.ok) return failed(t, res, t.enrollments.paidCancel);
  revalidatePath(`/${lang}/admin/cohorts/${cohortId}`);
  return { status: 'success', message: t.enrollments.cancelled };
}

// ---------- quizzes ----------

export async function saveQuizAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const lessonId = str(fd, 'lessonId');
  if (!UUID.test(lessonId)) return { status: 'error', message: t.common.error };
  let body: unknown;
  try {
    body = JSON.parse(str(fd, 'payload'));
  } catch {
    return { status: 'error', message: t.common.error };
  }
  const res = await asStaff(`/admin/catalog/lessons/${lessonId}/quiz`, { method: 'PUT', body });
  if (!res.ok) return failed(t, res, t.quiz.publishHint);
  revalidatePath(`/${lang}/admin/lessons/${lessonId}`);
  return { status: 'success', message: t.common.saved };
}
