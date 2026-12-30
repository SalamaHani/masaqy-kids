import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { GroupReport } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { IssueCertificates } from '@/components/trainer/issue-certificates';
import { PrintButton } from '@/components/trainer/print-button';
import { SessionRow } from '@/components/trainer/session-row';
import { tr } from '@/lib/cms';
import { formatDate, formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { AssignmentsSection } from '../../../admin/cohorts/[id]/assignments';

type Props = { params: Promise<{ lang: string; id: string }> };

const pct = (n: number | null, empty: string) => (n === null ? empty : `${n}%`);

/** One group: the report (children, attendance, lessons, quizzes, assignments) and its sessions. */
export default async function TrainerGroup({ params }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [dict, res] = await Promise.all([
    getDictionary(lang),
    asStaff<GroupReport>(`/teach/cohorts/${id}/report`),
  ]);
  if (!res.ok)
    return res.status === 403 ? <p role="alert">{dict.admin.common.noPermission}</p> : notFound();
  const r = res.data;
  const t = dict.trainer;
  const g = t.group;
  const c = r.cohort;
  const now = Date.now();
  // children who finished every lesson and have no certificate yet
  const ready = r.students.filter((s) => s.eligible && !s.certificate).map((s) => s.enrollmentId);
  const tiles = [
    { label: g.progress, value: pct(r.averages.progress, g.empty) },
    { label: g.attendance, value: pct(r.averages.attendance, g.empty) },
    { label: g.quiz, value: pct(r.averages.quiz, g.empty) },
    { label: g.assignments, value: pct(r.averages.assignment, g.empty) },
  ];

  return (
    <div className="space-y-6">
      <Link
        href={`/${lang}/trainer`}
        className="text-sm font-medium text-blue-600 hover:underline print:hidden"
      >
        {g.back}
      </Link>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="text-sm text-ink-muted">{tr(c.programName, lang)}</p>
          <h1 className="text-2xl font-bold text-plum-700">{tr(c.courseName, lang)}</h1>
          <p className="text-ink-soft">
            {formatDate(c.startsAt, lang)}
            {c.endsAt ? ` – ${formatDate(c.endsAt, lang)}` : ''}
            {tr(c.location, lang) ? ` · ${tr(c.location, lang)}` : ''}
          </p>
          {c.status === 'CANCELLED' ? <Badge tone="warning">{t.home.cancelled}</Badge> : null}
        </div>
        <PrintButton label={g.print} />
      </header>

      <section aria-labelledby="summary" className="space-y-3">
        <h2 id="summary" className="sr-only">
          {g.summary}
        </h2>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {tiles.map((x) => (
            <div key={x.label} className="rounded-card border border-line bg-white p-4">
              <dt className="text-sm text-ink-muted">{x.label}</dt>
              <dd className="text-2xl font-bold text-plum-700">{x.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section
        aria-labelledby="students"
        className="space-y-3 rounded-card border border-line bg-white p-5"
      >
        <h2 id="students" className="text-lg font-bold">
          {g.students.replace('{n}', String(r.students.length))}
        </h2>
        {r.students.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="border-b border-line text-start text-ink-muted">
                  <th scope="col" className="p-2 text-start font-medium">
                    {g.child}
                  </th>
                  <th scope="col" className="p-2 text-start font-medium">
                    {g.progress}
                  </th>
                  <th scope="col" className="p-2 text-start font-medium">
                    {g.attendance}
                  </th>
                  <th scope="col" className="p-2 text-start font-medium">
                    {g.quiz}
                  </th>
                  <th scope="col" className="p-2 text-start font-medium">
                    {g.assignments}
                  </th>
                  <th scope="col" className="p-2 text-start font-medium print:hidden">
                    {g.certificate}
                  </th>
                </tr>
              </thead>
              <tbody>
                {r.students.map((s) => (
                  <tr key={s.enrollmentId} className="border-b border-line last:border-0">
                    <th scope="row" className="p-2 text-start font-semibold">
                      {s.childName}
                    </th>
                    <td className="p-2">
                      <span className="font-semibold">{s.progressPercent}%</span>{' '}
                      <span className="text-ink-muted">
                        (
                        {g.lessonsDone
                          .replace('{done}', String(s.completedLessons))
                          .replace('{total}', String(r.lessons.length))}
                        )
                      </span>
                    </td>
                    <td className="p-2">
                      <span className="font-semibold">{pct(s.attendance.rate, g.empty)}</span>
                      <span className="block text-xs text-ink-muted">
                        {g.counts
                          .replace('{present}', String(s.attendance.present))
                          .replace('{late}', String(s.attendance.late))
                          .replace('{absent}', String(s.attendance.absent))
                          .replace('{excused}', String(s.attendance.excused))}
                      </span>
                    </td>
                    <td className="p-2">
                      <span className="font-semibold">{pct(s.quizAverage, g.empty)}</span>
                      {r.quizzes ? (
                        <span className="block text-xs text-ink-muted">
                          {g.passed
                            .replace('{n}', String(s.quizzesPassed))
                            .replace('{total}', String(r.quizzes))}
                        </span>
                      ) : null}
                    </td>
                    <td className="p-2">
                      <span className="font-semibold">{pct(s.assignmentAverage, g.empty)}</span>
                      {r.assignments ? (
                        <span className="block text-xs text-ink-muted">
                          {g.submitted
                            .replace('{n}', String(s.assignmentsSubmitted))
                            .replace('{total}', String(r.assignments))}
                        </span>
                      ) : null}
                    </td>
                    <td className="p-2 print:hidden">
                      {s.certificate ? (
                        s.certificate.revoked ? (
                          <Badge tone="warning">{g.revoked}</Badge>
                        ) : (
                          <a
                            href={`/api/teach/certificates/${s.certificate.id}`}
                            target="_blank"
                            rel="noopener"
                            className="font-semibold text-blue-600 hover:underline"
                          >
                            {g.openPdf}
                            <span dir="ltr" className="block text-xs text-ink-muted">
                              {s.certificate.code}
                            </span>
                          </a>
                        )
                      ) : s.eligible ? (
                        <IssueCertificates
                          lang={lang}
                          cohortId={c.id}
                          enrollmentIds={[s.enrollmentId]}
                          label={g.issue}
                        />
                      ) : (
                        <span className="text-xs text-ink-muted">{g.notEligible}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-ink-muted">{g.noStudents}</p>
        )}
        {ready.length > 1 ? (
          <div className="print:hidden">
            <IssueCertificates
              lang={lang}
              cohortId={c.id}
              enrollmentIds={ready}
              label={g.issueAll.replace('{n}', String(ready.length))}
              size="md"
            />
          </div>
        ) : null}
      </section>

      <section aria-labelledby="sessions" className="space-y-3">
        <h2 id="sessions" className="text-lg font-bold">
          {g.sessions}
        </h2>
        <ol className="space-y-2">
          {r.sessions.map((s) => (
            <li key={s.id} className="space-y-1">
              <p className="text-xs text-ink-muted">
                {formatDateTime(s.startsAt, lang)} · {s.past ? g.past : g.upcoming}
              </p>
              <SessionRow s={s} t={t} lang={lang} now={now} />
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="lessons"
        className="space-y-3 rounded-card border border-line bg-white p-5"
      >
        <h2 id="lessons" className="text-lg font-bold">
          {g.lessons}
        </h2>
        {r.lessons.length ? (
          <ul className="divide-y divide-line">
            {r.lessons.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {tr(l.title, lang)}{' '}
                  <span className="text-xs text-ink-muted">
                    ({dict.lessonTypes[l.type as keyof typeof dict.lessonTypes] ?? l.type})
                  </span>
                </span>
                <span className="text-sm text-ink-soft">
                  {g.lessonDone
                    .replace('{n}', String(l.completed))
                    .replace('{total}', String(r.students.length))}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-muted">{g.noLessons}</p>
        )}
      </section>

      <div className="print:hidden">
        <AssignmentsSection area="trainer" t={dict.admin} lang={lang} cohortId={c.id} />
      </div>
    </div>
  );
}
