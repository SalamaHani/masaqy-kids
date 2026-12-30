'use server';

import { revalidatePath } from 'next/cache';
import { isLocale } from '@/lib/i18n';
import { asChild } from '@/lib/session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** A child deletes one of their own saved works (the service checks it is theirs). */
export async function deleteArtworkAction(fd: FormData): Promise<void> {
  const id = String(fd.get('id') ?? '');
  const lang = String(fd.get('lang') ?? 'ar');
  if (!UUID.test(id) || !isLocale(lang)) return;
  await asChild(`/play/artworks/${id}`, { method: 'DELETE' });
  revalidatePath(`/${lang}/kids/center/my-work`);
}
