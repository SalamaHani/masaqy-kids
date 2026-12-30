'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { TicketView } from '@masaqy/contracts';
import { getDictionary, isLocale, type Locale } from '@/lib/i18n';
import { asParent } from '@/lib/session';

export interface SupportState {
  status: 'idle' | 'error';
  message?: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};

async function context(fd: FormData) {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  const dict = await getDictionary(lang);
  return { lang, t: dict.support, error: dict.admin.common.error };
}

type Problem = { code?: string };
function failed(c: Awaited<ReturnType<typeof context>>, p: Problem | undefined): SupportState {
  if (p?.code === 'TOO_MANY_TICKETS') return { status: 'error', message: c.t.tooMany };
  if (p?.code === 'TICKET_FULL') return { status: 'error', message: c.t.full };
  return { status: 'error', message: c.error };
}

export async function openTicketAction(_: SupportState, fd: FormData): Promise<SupportState> {
  const c = await context(fd);
  const childId = str(fd, 'childId');
  const res = await asParent<TicketView>('/support/tickets', {
    method: 'POST',
    body: {
      subject: str(fd, 'subject'),
      category: str(fd, 'category'),
      body: str(fd, 'body'),
      ...(UUID.test(childId) ? { childId } : {}),
    },
  });
  if (!res.ok) return failed(c, res.problem);
  revalidatePath(`/${c.lang}/parent/support`);
  redirect(`/${c.lang}/parent/support/${res.data.id}`);
}

export async function replyTicketAction(_: SupportState, fd: FormData): Promise<SupportState> {
  const c = await context(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: c.error };
  const res = await asParent(`/support/tickets/${id}/messages`, {
    method: 'POST',
    body: { body: str(fd, 'body') },
  });
  if (!res.ok) return failed(c, res.problem);
  revalidatePath(`/${c.lang}/parent/support/${id}`);
  return { status: 'idle' };
}

export async function closeTicketAction(fd: FormData): Promise<void> {
  const c = await context(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return;
  await asParent(`/support/tickets/${id}/close`, { method: 'POST' });
  revalidatePath(`/${c.lang}/parent/support/${id}`);
}
