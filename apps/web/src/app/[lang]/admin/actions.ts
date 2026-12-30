'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { cookies } from 'next/headers';
import { getDictionary, isLocale, type Dictionary, type Locale } from '@/lib/i18n';
import { CMS_TAG } from '@/lib/cms';
import { asStaff } from '@/lib/session';
import { ACCESS_COOKIE } from '@/lib/session-cookies';

export interface AdminState {
  status: 'idle' | 'error' | 'success';
  message?: string;
  errors?: string[];
}

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PAGE_KEY = /^[a-z-]{2,32}$/;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};
const bool = (fd: FormData, k: string) => fd.get(k) === 'on';

async function context(fd: FormData): Promise<{ lang: Locale; t: Dictionary['admin'] }> {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  return { lang, t: (await getDictionary(lang)).admin };
}

function id(fd: FormData, key = 'id'): string {
  const v = str(fd, key);
  if (!UUID.test(v)) throw new Error('invalid id');
  return v;
}

function pageKey(fd: FormData): string {
  const v = str(fd, 'pageKey');
  if (!PAGE_KEY.test(v)) throw new Error('invalid page key');
  return v;
}

async function done(
  t: Dictionary['admin'],
  res: { ok: boolean; problem?: { errors?: string[]; detail?: string } },
  paths: string[],
  publicContent = true,
): Promise<AdminState> {
  if (!res.ok)
    return {
      status: 'error',
      message: t.common.error,
      errors: res.problem?.errors ?? (res.problem?.detail ? [res.problem.detail] : undefined),
    };
  if (publicContent) updateTag(CMS_TAG);
  for (const p of paths) revalidatePath(p);
  return { status: 'success', message: t.common.saved };
}

// ---------- pages & sections ----------

export async function updatePageAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const key = pageKey(fd);
  const res = await asStaff(`/admin/cms/pages/${key}`, {
    method: 'PATCH',
    body: {
      titleAr: str(fd, 'titleAr'),
      titleEn: str(fd, 'titleEn'),
      descriptionAr: str(fd, 'descriptionAr'),
      descriptionEn: str(fd, 'descriptionEn'),
      published: bool(fd, 'published'),
    },
  });
  return done(t, res as never, [`/${lang}/admin/pages/${key}`]);
}

export async function updateSectionAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  let content: unknown;
  try {
    content = JSON.parse(str(fd, 'content'));
  } catch {
    return { status: 'error', message: t.common.error };
  }
  const res = await asStaff(`/admin/cms/sections/${id(fd)}`, {
    method: 'PATCH',
    body: { content, visible: bool(fd, 'visible') },
  });
  return done(t, res as never, [`/${lang}/admin/pages/${pageKey(fd)}`]);
}

export async function addSectionAction(fd: FormData): Promise<void> {
  const { lang } = await context(fd);
  const key = pageKey(fd);
  await asStaff(`/admin/cms/pages/${key}/sections`, { body: { type: str(fd, 'type') } });
  revalidatePath(`/${lang}/admin/pages/${key}`);
}

export async function moveSectionAction(fd: FormData): Promise<void> {
  const { lang } = await context(fd);
  const key = pageKey(fd);
  const order = str(fd, 'order')
    .split(',')
    .filter((x) => UUID.test(x));
  const res = await asStaff(`/admin/cms/pages/${key}/sections/order`, {
    method: 'PUT',
    body: { ids: order },
  });
  if (res.ok) updateTag(CMS_TAG);
  revalidatePath(`/${lang}/admin/pages/${key}`);
}

export async function deleteSectionAction(fd: FormData): Promise<void> {
  const { lang } = await context(fd);
  const key = pageKey(fd);
  const res = await asStaff(`/admin/cms/sections/${id(fd)}`, { method: 'DELETE' });
  if (res.ok) updateTag(CMS_TAG);
  revalidatePath(`/${lang}/admin/pages/${key}`);
}

// ---------- FAQ ----------

function faqBody(fd: FormData) {
  return {
    category: str(fd, 'category'),
    questionAr: str(fd, 'questionAr'),
    questionEn: str(fd, 'questionEn'),
    answerAr: str(fd, 'answerAr'),
    answerEn: str(fd, 'answerEn'),
    position: Number(str(fd, 'position') || 0),
    published: bool(fd, 'published'),
  };
}

export async function saveFaqAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const existing = str(fd, 'id');
  const res = existing
    ? await asStaff(`/admin/cms/faq/${id(fd)}`, { method: 'PATCH', body: faqBody(fd) })
    : await asStaff('/admin/cms/faq', { body: faqBody(fd) });
  return done(t, res as never, [`/${lang}/admin/faq`]);
}

export async function deleteFaqAction(fd: FormData): Promise<void> {
  const { lang } = await context(fd);
  const res = await asStaff(`/admin/cms/faq/${id(fd)}`, { method: 'DELETE' });
  if (res.ok) updateTag(CMS_TAG);
  revalidatePath(`/${lang}/admin/faq`);
}

// ---------- settings ----------

export async function saveSettingsAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const res = await asStaff('/admin/cms/settings', {
    method: 'PUT',
    body: {
      phone: str(fd, 'phone'),
      email: str(fd, 'email'),
      whatsapp: str(fd, 'whatsapp'),
      address: { ar: str(fd, 'addressAr'), en: str(fd, 'addressEn') },
      socials: Object.fromEntries(
        ['instagram', 'x', 'tiktok', 'snapchat', 'youtube', 'linkedin'].map((k) => [
          k,
          str(fd, `social_${k}`),
        ]),
      ),
    },
  });
  return done(t, res as never, [`/${lang}/admin/settings`]);
}

// ---------- media ----------

/** Forwards the upload as multipart; the service checks the real file type and size. */
export async function uploadMediaAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const file = fd.get('file');
  if (!(file instanceof File) || file.size === 0)
    return { status: 'error', message: t.media.badType };
  if (file.size > 5 * 1024 * 1024) return { status: 'error', message: t.media.tooBig };

  const body = new FormData();
  body.set('file', file, file.name);
  body.set('altAr', str(fd, 'altAr'));
  body.set('altEn', str(fd, 'altEn'));
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  const res = await fetch(`${GATEWAY_URL}/api/v1/admin/cms/media`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token ?? ''}` },
    body,
    cache: 'no-store',
  }).catch(() => null);
  if (!res?.ok) {
    return {
      status: 'error',
      message:
        res?.status === 413
          ? t.media.tooBig
          : res?.status === 400
            ? t.media.badType
            : t.common.error,
    };
  }
  revalidatePath(`/${lang}/admin/media`);
  return { status: 'success', message: t.media.uploaded };
}

export async function deleteMediaAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const res = await asStaff(`/admin/cms/media/${id(fd)}`, { method: 'DELETE' });
  if (!res.ok)
    return { status: 'error', message: res.status === 409 ? t.media.inUse : t.common.error };
  revalidatePath(`/${lang}/admin/media`);
  return { status: 'success', message: t.common.deleted };
}

// ---------- partnership requests & contact messages ----------

export async function updateRequestAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const kind = str(fd, 'kind') === 'messages' ? 'messages' : 'partnerships';
  const res = await asStaff(`/admin/forms/${kind}/${id(fd)}`, {
    method: 'PATCH',
    body: { status: str(fd, 'status'), notes: str(fd, 'notes') },
  });
  return done(t, res as never, [`/${lang}/admin/${kind}`], false);
}
