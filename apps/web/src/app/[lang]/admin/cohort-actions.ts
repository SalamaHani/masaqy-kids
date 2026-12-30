'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { CATALOG_TAG } from '@/lib/catalog';
import { fromSaudiLocalInput } from '@/lib/datetime';
import { getDictionary, isLocale, type Dictionary, type Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import type { AdminState } from './actions';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};
const int = (fd: FormData, k: string) => {
  const n = Number(str(fd, k));
  return Number.isInteger(n) ? n : -1;
};

async function ctx(fd: FormData): Promise<{ lang: Locale; t: Dictionary['admin'] }> {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  return { lang, t: (await getDictionary(lang)).admin };
}

function failed(
  t: Dictionary['admin'],
  res: { status: number; problem: { errors?: string[]; detail?: string } },
  conflict?: string,
): AdminState {
  if (res.status === 409 && conflict) return { status: 'error', message: conflict };
  const p = res.problem;
  return {
    status: 'error',
    message: t.common.error,
    errors: p.errors ?? (p.detail ? [p.detail] : undefined),
  };
}

function done(lang: Locale, id: string) {
  updateTag(CATALOG_TAG);
  revalidatePath(`/${lang}/admin/cohorts/${id}`);
}

/** The trainer's display name comes from identity, never from the form. */
async function trainer(
  fd: FormData,
): Promise<{ trainerId: string | null; trainerName: string } | null> {
  const id = str(fd, 'trainerId');
  if (!id) return { trainerId: null, trainerName: '' };
  if (!UUID.test(id)) return null;
  const res = await asStaff<{ id: string; name: string; roles: string[]; status: string }>(
    `/admin/users/${id}`,
  );
  if (!res.ok || !res.data.roles.includes('TRAINER') || res.data.status !== 'ACTIVE') return null;
  return { trainerId: res.data.id, trainerName: res.data.name };
}

function settings(fd: FormData) {
  return {
    location: { ar: str(fd, 'locationAr'), en: str(fd, 'locationEn') },
    capacity: int(fd, 'capacity'),
    enrollmentOpensAt: fromSaudiLocalInput(str(fd, 'opensAt')),
    enrollmentClosesAt: fromSaudiLocalInput(str(fd, 'closesAt')),
    published: fd.get('published') === 'on',
  };
}

function schedule(fd: FormData) {
  return {
    startsOn: str(fd, 'startsOn'),
    weekdays: fd
      .getAll('weekdays')
      .map((v) => Number(v))
      .filter((n) => Number.isInteger(n)),
    startTime: str(fd, 'startTime'),
    count: int(fd, 'count'),
    minutes: int(fd, 'minutes'),
  };
}

export async function createCohortAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const who = await trainer(fd);
  if (!who) return { status: 'error', message: t.common.error, errors: [t.cohorts.noTrainer] };
  const res = await asStaff<{ id: string }>('/admin/catalog/cohorts', {
    body: { courseId: str(fd, 'courseId'), ...who, ...settings(fd), schedule: schedule(fd) },
  });
  if (!res.ok) return failed(t, res);
  updateTag(CATALOG_TAG);
  redirect(`/${lang}/admin/cohorts/${res.data.id}?created=1`);
}

export async function updateCohortAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const who = await trainer(fd);
  if (!who) return { status: 'error', message: t.common.error, errors: [t.cohorts.noTrainer] };
  const res = await asStaff(`/admin/catalog/cohorts/${id}`, {
    method: 'PUT',
    body: {
      ...who,
      ...settings(fd),
      status: str(fd, 'status') === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE',
    },
  });
  if (!res.ok) return failed(t, res, t.cohorts.hasSeats);
  done(lang, id);
  return { status: 'success', message: t.common.saved };
}

export async function enrollmentAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/cohorts/${id}/enrollment`, {
    body: { open: str(fd, 'open') === 'true' },
  });
  if (!res.ok) return failed(t, res);
  done(lang, id);
  return { status: 'success', message: t.common.saved };
}

export async function rescheduleAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/cohorts/${id}/schedule`, {
    method: 'PUT',
    body: schedule(fd),
  });
  if (!res.ok) return failed(t, res, t.cohorts.attendanceTaken);
  done(lang, id);
  return { status: 'success', message: t.common.saved };
}

export async function moveSessionAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  const sessionId = str(fd, 'sessionId');
  const startsAt = fromSaudiLocalInput(str(fd, 'startsAt'));
  if (!UUID.test(id) || !UUID.test(sessionId) || !startsAt)
    return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/cohorts/${id}/sessions/${sessionId}`, {
    method: 'PATCH',
    body: { startsAt, minutes: int(fd, 'minutes') },
  });
  if (!res.ok) return failed(t, res);
  done(lang, id);
  return { status: 'success', message: t.common.saved };
}

export async function deleteCohortAction(_: AdminState, fd: FormData): Promise<AdminState> {
  const { lang, t } = await ctx(fd);
  const id = str(fd, 'id');
  if (!UUID.test(id)) return { status: 'error', message: t.common.error };
  const res = await asStaff(`/admin/catalog/cohorts/${id}`, { method: 'DELETE' });
  if (!res.ok) return failed(t, res, t.cohorts.hasSeats);
  updateTag(CATALOG_TAG);
  redirect(`/${lang}/admin/cohorts`);
}
