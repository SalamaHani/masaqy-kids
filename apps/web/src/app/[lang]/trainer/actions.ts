'use server';

import { revalidatePath } from 'next/cache';
import { ATTENDANCE_STATUSES, type AttendanceStatus } from '@masaqy/contracts';
import { getDictionary, isLocale, type Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type AttendanceState = { status: 'idle' | 'success' | 'error'; message?: string };

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v.trim() : '';
};

/** Saves one session's attendance: a status (and an optional note) for every child. */
export async function saveAttendanceAction(
  _: AttendanceState,
  fd: FormData,
): Promise<AttendanceState> {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  const t = (await getDictionary(lang)).trainer.attendance;
  const sessionId = str(fd, 'sessionId');
  const cohortId = str(fd, 'cohortId');
  const ids = fd.getAll('enrollmentId').map(String);
  if (!UUID.test(sessionId) || !UUID.test(cohortId) || !ids.every((id) => UUID.test(id)))
    return { status: 'error', message: t.error };

  const marks: { enrollmentId: string; status: AttendanceStatus; note: string }[] = [];
  for (const id of ids) {
    const status = str(fd, `status-${id}`) as AttendanceStatus;
    if (!ATTENDANCE_STATUSES.includes(status)) return { status: 'error', message: t.pickAll };
    marks.push({ enrollmentId: id, status, note: str(fd, `note-${id}`).slice(0, 300) });
  }
  if (!marks.length) return { status: 'error', message: t.error };

  const res = await asStaff(`/teach/sessions/${sessionId}/attendance`, {
    method: 'PUT',
    body: { marks },
  });
  if (!res.ok) return { status: 'error', message: res.status === 409 ? t.closed : t.error };
  revalidatePath(`/${lang}/trainer/sessions/${sessionId}`);
  revalidatePath(`/${lang}/trainer/groups/${cohortId}`);
  revalidatePath(`/${lang}/trainer`);
  return { status: 'success', message: t.saved };
}

/** Issues certificates to the chosen children (the service skips anyone not yet eligible). */
export async function issueCertificatesAction(
  _: AttendanceState,
  fd: FormData,
): Promise<AttendanceState> {
  const raw = str(fd, 'lang');
  const lang: Locale = isLocale(raw) ? raw : 'ar';
  const t = (await getDictionary(lang)).trainer.group;
  const cohortId = str(fd, 'cohortId');
  const enrollmentIds = fd
    .getAll('enrollmentId')
    .map(String)
    .filter((v) => UUID.test(v));
  if (!UUID.test(cohortId) || !enrollmentIds.length)
    return { status: 'error', message: t.issueError };
  const res = await asStaff<{ issued: unknown[] }>(`/teach/cohorts/${cohortId}/certificates`, {
    body: { enrollmentIds },
  });
  if (!res.ok) return { status: 'error', message: t.issueError };
  revalidatePath(`/${lang}/trainer/groups/${cohortId}`);
  return { status: 'success', message: t.issued.replace('{n}', String(res.data.issued.length)) };
}
