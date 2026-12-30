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

/** Refunds a paid order through Moyasar; billing then releases the child's place. */
export async function refundOrderAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  const t = (await getDictionary(lang)).admin;
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/billing/orders/${id}/refund`, {
    body: { reason: str(fd, 'reason').slice(0, 300) },
  });
  if (!res.ok) {
    if (res.status === 409) return { status: 'error', message: t.payments.notPaid };
    return {
      status: 'error',
      message: t.common.error,
      errors: res.problem.errors ?? (res.problem.detail ? [res.problem.detail] : undefined),
    };
  }
  revalidatePath(`/${lang}/admin/payments`);
  return { status: 'success', message: t.payments.refunded };
}
