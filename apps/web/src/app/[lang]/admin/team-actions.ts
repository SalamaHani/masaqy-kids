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

/** Invites a trainer or an administrator: identity emails a link to choose a password. */
export async function inviteStaffAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const role = str(fd, 'role');
  if (role !== 'TRAINER' && role !== 'ADMIN') return { status: 'error', message: t.common.error };
  const email = str(fd, 'email').toLowerCase();
  const res = await asStaff('/admin/users', {
    body: { name: str(fd, 'name'), email, role, locale: lang },
  });
  if (!res.ok) {
    if (res.status === 409) return { status: 'error', message: t.team.exists };
    const p = res.problem;
    return {
      status: 'error',
      message: t.common.error,
      errors: p.errors ?? (p.detail ? [p.detail] : undefined),
    };
  }
  revalidatePath(`/${lang}/admin/team`);
  return { status: 'success', message: t.team.invited.replace('{email}', email) };
}

/** Disables or re-enables a team member's account. */
export async function setStaffStatusAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  const status = str(fd, 'status');
  if (!UUID.test(id) || (status !== 'ACTIVE' && status !== 'DISABLED'))
    return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/users/${id}/status`, { method: 'PATCH', body: { status } });
  if (!res.ok) {
    const p = res.problem;
    return { status: 'error', message: p.detail ?? t.common.error };
  }
  revalidatePath(`/${lang}/admin/team`);
  return { status: 'success', message: t.team.updated };
}
