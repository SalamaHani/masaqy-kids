'use server';

import { revalidatePath } from 'next/cache';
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

/** Approve (publish) or reject a project. The service re-checks the parent's consents live. */
export async function reviewProjectAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  const decision = str(fd, 'decision');
  if (!UUID.test(id) || (decision !== 'APPROVE' && decision !== 'REJECT'))
    return { status: 'error', message: t.common.error };
  const note = str(fd, 'note').slice(0, 500);
  const body =
    decision === 'APPROVE'
      ? { decision, showsChild: fd.get('showsChild') === 'on', note }
      : { decision, note };
  const res = await asStaff(`/admin/catalog/gallery/${id}/review`, { body });
  if (!res.ok) {
    const problem = JSON.stringify(res.problem);
    if (problem.includes('NO_WORK_CONSENT')) return { status: 'error', message: t.gallery.noWork };
    if (problem.includes('NO_IMAGE_CONSENT'))
      return { status: 'error', message: t.gallery.noImage };
    if (res.status === 409) return { status: 'error', message: t.gallery.withdrawn };
    return {
      status: 'error',
      message: t.common.error,
      errors: res.problem.errors ?? (res.problem.detail ? [res.problem.detail] : undefined),
    };
  }
  revalidatePath(`/${lang}/admin/gallery/${id}`);
  revalidatePath(`/${lang}/admin/gallery`);
  return {
    status: 'success',
    message: decision === 'APPROVE' ? t.gallery.approved : t.gallery.rejected,
  };
}

export async function revokeCertificateAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/certificates/${id}/revoke`, {
    body: { reason: str(fd, 'reason').slice(0, 300) },
  });
  if (!res.ok)
    return {
      status: 'error',
      message: t.common.error,
      errors: res.problem.errors ?? (res.problem.detail ? [res.problem.detail] : undefined),
    };
  revalidatePath(`/${lang}/admin/certificates`);
  return { status: 'success', message: t.certificates.revokedDone };
}
