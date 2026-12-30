'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { CATALOG_TAG } from '@/lib/catalog';
import { getDictionary, isLocale, type Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import type { AdminState } from './actions';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};

async function ctx(fd: FormData) {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  return { lang, t: (await getDictionary(lang)).admin };
}

/**
 * Saves a program or course. The form posts the whole object as JSON;
 * the catalog service validates it strictly and answers with field-level errors.
 */
async function save(kind: 'programs' | 'courses', fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  if (id && !UUID.test(id)) return { status: 'error', message: t.common.error };
  let body: unknown;
  try {
    body = JSON.parse(str(fd, 'payload'));
  } catch {
    return { status: 'error', message: t.common.error };
  }
  const res = id
    ? await asStaff<{ id: string }>(`/admin/catalog/${kind}/${id}`, { method: 'PUT', body })
    : await asStaff<{ id: string }>(`/admin/catalog/${kind}`, { body });
  if (!res.ok) {
    const p = res.problem;
    return {
      status: 'error',
      message: t.common.error,
      errors: p.errors ?? (p.detail ? [p.detail] : undefined),
    };
  }
  updateTag(CATALOG_TAG);
  revalidatePath(`/${lang}/admin/${kind}`);
  if (!id) redirect(`/${lang}/admin/${kind}/${res.data.id}?created=1`);
  return { status: 'success', message: t.common.saved };
}

export async function saveProgramAction(_: AdminState, fd: FormData): Promise<AdminState> {
  return save('programs', fd);
}

export async function saveCourseAction(_: AdminState, fd: FormData): Promise<AdminState> {
  return save('courses', fd);
}

export async function deleteCatalogAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const kind = str(fd, 'kind') === 'courses' ? 'courses' : 'programs';
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/${kind}/${id}`, { method: 'DELETE' });
  if (!res.ok) {
    return { status: 'error', message: res.status === 409 ? t.catalog.hasCourses : t.common.error };
  }
  updateTag(CATALOG_TAG);
  redirect(`/${lang}/admin/${kind}`);
}
