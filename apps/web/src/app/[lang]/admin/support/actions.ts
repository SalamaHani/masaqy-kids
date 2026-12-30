'use server';

import { revalidatePath } from 'next/cache';
import { TICKET_STATUSES, type TicketStatus } from '@masaqy/contracts';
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

/** The team's answer: the parent sees it in their account and gets an email (ADR 0020). */
export async function answerTicketAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/support/tickets/${id}/messages`, {
    method: 'POST',
    body: { body: str(fd, 'body') },
  });
  if (!res.ok) return { status: 'error', message: t.common.error };
  revalidatePath(`/${lang}/admin/support`, 'layout');
  return { status: 'success', message: t.common.saved };
}

export async function ticketStatusAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await context(fd);
  const id = str(fd, 'id');
  const status = str(fd, 'status') as TicketStatus;
  if (!UUID.test(id) || !TICKET_STATUSES.includes(status))
    return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/support/tickets/${id}`, { method: 'PATCH', body: { status } });
  if (!res.ok) return { status: 'error', message: t.common.error };
  revalidatePath(`/${lang}/admin/support`, 'layout');
  return { status: 'success', message: t.common.saved };
}
