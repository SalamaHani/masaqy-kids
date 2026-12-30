'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isLocale, type Locale } from '@/lib/i18n';
import { asParent } from '@/lib/session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** only paths inside our own app: never an open redirect */
const SAFE_LINK = /^\/(parent|trainer|admin|account)(\/[\w\-/]*)?$/;

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === 'string' ? v.trim() : '';
};
const langOf = (fd: FormData): Locale => {
  const raw = str(fd, 'lang');
  return isLocale(raw) ? raw : 'ar';
};

/** Marks one notification as read, then opens what it is about (or stays on the list). */
export async function openNotificationAction(fd: FormData): Promise<void> {
  const lang = langOf(fd);
  const id = str(fd, 'id');
  const link = str(fd, 'link');
  if (UUID.test(id)) await asParent(`/notifications/${id}/read`, { method: 'POST' });
  revalidatePath(`/${lang}`, 'layout');
  redirect(SAFE_LINK.test(link) ? `/${lang}${link}` : `/${lang}/account/notifications`);
}

export async function markAllReadAction(fd: FormData): Promise<void> {
  const lang = langOf(fd);
  await asParent('/notifications/read-all', { method: 'POST' });
  revalidatePath(`/${lang}`, 'layout');
}
