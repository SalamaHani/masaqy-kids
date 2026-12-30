'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { AdminStory } from '@masaqy/contracts';
import { getDictionary, isLocale, type Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import type { AdminState } from '../actions';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};

async function context(fd: FormData) {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  return { lang, t: (await getDictionary(lang)).admin };
}

type Res = { ok: boolean; problem?: { code?: string; errors?: string[]; detail?: string } };
function failed(t: Awaited<ReturnType<typeof context>>['t'], res: Res): AdminState {
  if (res.problem?.code === 'SLUG_TAKEN') return { status: 'error', message: t.stories.slugTaken };
  return {
    status: 'error',
    message: t.common.error,
    errors: res.problem?.errors ?? (res.problem?.detail ? [res.problem.detail] : undefined),
  };
}

/** Creates a story (as a draft) or saves the whole of an existing one; the service checks it all. */
export async function saveStoryAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const id = str(fd, 'id');
  let body: unknown;
  try {
    body = JSON.parse(str(fd, 'story'));
  } catch {
    return { status: 'error', message: t.common.error };
  }
  if (id && !UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = id
    ? await asStaff<AdminStory>(`/admin/activities/stories/${id}`, { method: 'PATCH', body })
    : await asStaff<AdminStory>('/admin/activities/stories', { method: 'POST', body });
  if (!res.ok) return failed(t, res);
  revalidatePath(`/${lang}/admin/stories`);
  if (!id) redirect(`/${lang}/admin/stories/${res.data.id}?created=1`);
  return { status: 'success', message: t.stories.saved };
}

/** Publish/hide, free/members only. */
export async function toggleStoryAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const patch: Record<string, boolean> = {};
  if (fd.has('published')) patch.published = str(fd, 'published') === 'true';
  if (fd.has('isFree')) patch.isFree = str(fd, 'isFree') === 'true';
  const res = await asStaff(`/admin/activities/stories/${id}`, { method: 'PATCH', body: patch });
  if (!res.ok) return failed(t, res);
  revalidatePath(`/${lang}/admin/stories`);
  return { status: 'success', message: t.common.saved };
}

export async function deleteStoryAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/activities/stories/${id}`, { method: 'DELETE' });
  if (!res.ok) return failed(t, res);
  revalidatePath(`/${lang}/admin/stories`);
  return { status: 'success', message: t.common.deleted };
}
