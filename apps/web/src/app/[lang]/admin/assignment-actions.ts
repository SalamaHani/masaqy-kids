'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fromSaudiLocalInput } from '@/lib/datetime';
import { getDictionary, isLocale, type Dictionary, type Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import type { AdminState } from './actions';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};

/** Which staff area the form was sent from: the admin pages or the trainer's. */
export type StaffArea = 'admin' | 'trainer';

async function ctx(
  fd: FormData,
): Promise<{ lang: Locale; t: Dictionary['admin']; area: StaffArea }> {
  const area: StaffArea = str(fd, 'area') === 'trainer' ? 'trainer' : 'admin';
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  return { lang, t: (await getDictionary(lang)).admin, area };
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

function body(fd: FormData) {
  return {
    title: { ar: str(fd, 'titleAr'), en: str(fd, 'titleEn') },
    instructions: { ar: str(fd, 'instructionsAr'), en: str(fd, 'instructionsEn') },
    dueAt: fromSaudiLocalInput(str(fd, 'dueAt')),
    maxScore: Number(str(fd, 'maxScore')) || 10,
    published: fd.get('published') === 'on',
  };
}

export async function createAssignmentAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t, area } = await ctx(fd);
  const cohortId = str(fd, 'cohortId');
  if (!UUID.test(cohortId)) return { status: 'error', message: t.common.error };
  const res = await asStaff<{ id: string }>(`/admin/catalog/cohorts/${cohortId}/assignments`, {
    body: body(fd),
  });
  if (!res.ok) return failed(t, res);
  redirect(`/${lang}/${area}/assignments/${res.data.id}?created=1`);
}

export async function updateAssignmentAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t, area } = await ctx(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/assignments/${id}`, { method: 'PUT', body: body(fd) });
  if (!res.ok) return failed(t, res);
  revalidatePath(`/${lang}/${area}/assignments/${id}`);
  return { status: 'success', message: t.common.saved };
}

export async function deleteAssignmentAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t, area } = await ctx(fd);
  const id = str(fd, 'id');
  const cohortId = str(fd, 'cohortId');
  if (!UUID.test(id) || !UUID.test(cohortId)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/assignments/${id}`, { method: 'DELETE' });
  if (!res.ok) return failed(t, res, t.assignments.hasSubmissions);
  redirect(
    area === 'trainer'
      ? `/${lang}/trainer/groups/${cohortId}#assignments`
      : `/${lang}/admin/cohorts/${cohortId}#assignments`,
  );
}

export async function reviewSubmissionAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t, area } = await ctx(fd);
  const id = str(fd, 'id');
  const assignmentId = str(fd, 'assignmentId');
  if (!UUID.test(id) || !UUID.test(assignmentId))
    return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/submissions/${id}/review`, {
    body: { score: Number(str(fd, 'score')), feedback: str(fd, 'feedback') },
  });
  if (!res.ok) return failed(t, res);
  revalidatePath(`/${lang}/${area}/assignments/${assignmentId}`);
  return { status: 'success', message: t.assignments.reviewed };
}
