'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { TEMPLATE_SVG_MAX_BYTES } from '@masaqy/contracts';
import { getDictionary, isLocale, type Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { ACCESS_COOKIE } from '@/lib/session-cookies';
import type { AdminState } from '../actions';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';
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

/** Uploads an SVG drawing as a draft; the service keeps only its shapes (ADR 0018). */
export async function uploadTemplateAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const c = t.coloring;
  const file = fd.get('file');
  if (!(file instanceof File) || !file.size)
    return { status: 'error', message: c.badSvg.replace('{reason}', c.file) };
  if (file.size > TEMPLATE_SVG_MAX_BYTES) return { status: 'error', message: t.media.tooBig };
  const body = new FormData();
  body.set('file', file, file.name);
  for (const k of ['categoryId', 'titleAr', 'titleEn', 'ageMin', 'ageMax']) body.set(k, str(fd, k));
  body.set('isFree', fd.get('isFree') === 'on' ? 'true' : 'false');
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  const res = await fetch(`${GATEWAY_URL}/api/v1/admin/activities/coloring/templates`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token ?? ''}` },
    body,
    cache: 'no-store',
  }).catch(() => null);
  if (!res) return { status: 'error', message: t.common.error };
  const json = (await res.json().catch(() => ({}))) as {
    skipped?: number;
    detail?: string;
    code?: string;
    errors?: string[];
  };
  if (!res.ok)
    return {
      status: 'error',
      message:
        json.code === 'BAD_SVG' ? c.badSvg.replace('{reason}', json.detail ?? '') : t.common.error,
      errors:
        json.code === 'BAD_SVG'
          ? undefined
          : (json.errors ?? (json.detail ? [json.detail] : undefined)),
    };
  revalidatePath(`/${lang}/admin/coloring`);
  return {
    status: 'success',
    message: json.skipped
      ? `${c.uploaded} ${c.skipped.replace('{n}', String(json.skipped))}`
      : c.uploaded,
  };
}

/** Publish/hide, free/members only. */
export async function updateTemplateAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const patch: Record<string, boolean> = {};
  if (fd.has('published')) patch.published = str(fd, 'published') === 'true';
  if (fd.has('isFree')) patch.isFree = str(fd, 'isFree') === 'true';
  const res = await asStaff(`/admin/activities/coloring/templates/${id}`, {
    method: 'PATCH',
    body: patch,
  });
  if (!res.ok) return { status: 'error', message: t.common.error };
  revalidatePath(`/${lang}/admin/coloring`);
  return { status: 'success', message: t.common.saved };
}

export async function deleteTemplateAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/activities/coloring/templates/${id}`, { method: 'DELETE' });
  if (!res.ok) return { status: 'error', message: t.common.error };
  revalidatePath(`/${lang}/admin/coloring`);
  return { status: 'success', message: t.common.deleted };
}
