import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FileText } from 'lucide-react';
import type { Assignment, StaffSubmission } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import type { StaffArea } from './assignment-actions';
import { AssignmentForm, DeleteAssignmentForm, ReviewForm } from './assignment-forms';

export type AssignmentPageProps = {
  params: Promise<{ lang: string; id: string }>;
  searchParams: Promise<{ created?: string }>;
};

/**
 * One assignment: every child's submission with a review form, then its settings. Shared by the
 * admin pages and the trainer's (the service lets the group's trainer through).
 */
export async function AssignmentDetail({
  params,
  searchParams,
  area,
}: AssignmentPageProps & { area: StaffArea }) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [dict, res, subs, { created }] = await Promise.all([
    getDictionary(lang),
    asStaff<Assignment>(`/admin/catalog/assignments/${id}`),
    asStaff<StaffSubmission[]>(`/admin/catalog/assignments/${id}/submissions`),
    searchParams,
  ]);
  const back = area === 'trainer' ? `/${lang}/trainer/groups/` : `/${lang}/admin/cohorts/`;
  if (!res.ok)
    return res.status === 403 ? <p role="alert">{dict.admin.common.noPermission}</p> : notFound();
  const a = res.data;
  const t = dict.admin;
  const list = subs.ok ? subs.data : [];

  return (
    <div className="space-y-5">
      <Link
        href={`${back}${a.cohortId}#assignments`}
        className="text-sm font-medium text-blue-600 hover:underline"
      >
        {t.assignments.back}
      </Link>
      <h1 className="text-2xl font-bold text-plum-700">{tr(a.title, lang)}</h1>
      {created ? (
        <p role="status" className="rounded-xl bg-success-bg px-3 py-2 text-sm text-success">
          {t.assignments.created}
        </p>
      ) : null}

      <section
        aria-labelledby="submissions"
        className="space-y-3 rounded-card border border-line bg-white p-5"
      >
        <h2 id="submissions" className="text-lg font-bold">
          {t.assignments.submissions.replace('{n}', String(list.length))}
        </h2>
        {list.length ? (
          <ul className="space-y-4">
            {list.map((s) => (
              <li key={s.id} className="space-y-3 rounded-xl border border-line p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{s.childName}</span>
                  <span className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                    {formatDateTime(s.submittedAt, lang)}
                    {s.late ? <Badge tone="warning">{t.assignments.late}</Badge> : null}
                    <Badge tone={s.status === 'REVIEWED' ? 'success' : 'sun'}>
                      {s.status === 'REVIEWED' ? t.assignments.reviewed : t.assignments.waiting}
                    </Badge>
                  </span>
                </div>
                {s.text ? <p className="whitespace-pre-line text-ink-soft">{s.text}</p> : null}
                {s.files.length ? (
                  <ul className="flex flex-wrap gap-2">
                    {s.files.map((f) => (
                      <li key={f.id}>
                        <a
                          href={`/api/admin/submission-files/${f.id}`}
                          target="_blank"
                          rel="noopener"
                          className="flex items-center gap-2 rounded-xl bg-paper px-3 py-2 text-sm ring-1 ring-line hover:ring-plum-300"
                        >
                          <FileText aria-hidden="true" className="size-4 text-plum-600" />
                          {f.name}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <ReviewForm
                  area={area}
                  t={t}
                  lang={lang}
                  assignmentId={a.id}
                  maxScore={a.maxScore}
                  s={s}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-muted">{t.assignments.noSubmissions}</p>
        )}
      </section>

      <section className="rounded-card border border-line bg-white p-5">
        <AssignmentForm key={a.id} area={area} t={t} lang={lang} assignment={a} />
      </section>
      <DeleteAssignmentForm area={area} t={t} lang={lang} id={a.id} cohortId={a.cohortId} />
    </div>
  );
}
