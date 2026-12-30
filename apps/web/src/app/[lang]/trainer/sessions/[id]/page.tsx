import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AttendanceSheet } from '@masaqy/contracts';
import { AttendanceForm } from '@/components/trainer/attendance-form';
import { tr } from '@/lib/cms';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';

type Props = { params: Promise<{ lang: string; id: string }> };

/** Attendance for one session. Before it opens, the list is shown read-only. */
export default async function SessionAttendance({ params }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [dict, res] = await Promise.all([
    getDictionary(lang),
    asStaff<AttendanceSheet>(`/teach/sessions/${id}/attendance`),
  ]);
  if (!res.ok)
    return res.status === 403 ? <p role="alert">{dict.admin.common.noPermission}</p> : notFound();
  const { session: s, rows, canMark } = res.data;
  const t = dict.trainer.attendance;

  return (
    <div className="space-y-5">
      <Link
        href={`/${lang}/trainer/groups/${s.cohortId}`}
        className="text-sm font-medium text-blue-600 hover:underline"
      >
        {t.back}
      </Link>
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">
          {t.title.replace('{course}', tr(s.courseName, lang)).replace('{n}', String(s.index))}
        </h1>
        <p className="text-ink-soft">
          <time dateTime={s.startsAt}>{formatDateTime(s.startsAt, lang)}</time>
        </p>
      </header>

      {!rows.length ? (
        <p className="rounded-xl bg-paper p-4 text-ink-soft">{t.noStudents}</p>
      ) : canMark ? (
        <AttendanceForm t={t} lang={lang} sessionId={s.id} cohortId={s.cohortId} rows={rows} />
      ) : (
        <>
          <p role="status" className="rounded-xl bg-paper p-4 text-ink-soft">
            {t.notYet}
          </p>
          <ul className="divide-y divide-line rounded-xl border border-line bg-white">
            {rows.map((r) => (
              <li key={r.enrollmentId} className="p-3 font-medium">
                {r.childName}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
