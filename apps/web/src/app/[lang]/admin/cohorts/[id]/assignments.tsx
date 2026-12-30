import Link from 'next/link';
import type { Assignment } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { formatDateTime } from '@/lib/datetime';
import type { Dictionary, Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import type { StaffArea } from '../../assignment-actions';
import { AssignmentForm } from '../../assignment-forms';

type Row = Assignment & { submissions: number; toReview: number };

/** The group's assignments: the list with how many wait for review, and a form for a new one. */
export async function AssignmentsSection({
  area = 'admin',
  t,
  lang,
  cohortId,
}: {
  area?: StaffArea;
  t: Dictionary['admin'];
  lang: Locale;
  cohortId: string;
}) {
  const a = t.assignments;
  const res = await asStaff<Row[]>(`/admin/catalog/cohorts/${cohortId}/assignments`);
  if (!res.ok) return null;

  return (
    <section
      id="assignments"
      aria-labelledby="assignments-title"
      className="space-y-4 rounded-card border border-line bg-white p-5"
    >
      <h2 id="assignments-title" className="text-lg font-bold">
        {a.title} ({res.data.length})
      </h2>
      {res.data.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {res.data.map((x) => (
            <li key={x.id}>
              <Link
                href={`/${lang}/${area}/assignments/${x.id}`}
                className="flex flex-wrap items-center justify-between gap-3 p-3 hover:bg-paper"
              >
                <span>
                  <span className="block font-semibold">{tr(x.title, lang)}</span>
                  <span className="block text-sm text-ink-muted">
                    {x.dueAt ? formatDateTime(x.dueAt, lang) : '—'}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="text-ink-muted">
                    {a.submissions.replace('{n}', String(x.submissions))}
                  </span>
                  {x.toReview ? (
                    <Badge tone="sun">{a.toReview.replace('{n}', String(x.toReview))}</Badge>
                  ) : null}
                  <Badge tone={x.published ? 'success' : 'warning'}>
                    {x.published ? t.common.published : t.common.draft}
                  </Badge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">{a.none}</p>
      )}
      <details className="rounded-xl bg-paper p-4">
        <summary className="cursor-pointer font-semibold">{a.new}</summary>
        <div className="mt-4">
          <AssignmentForm t={t} lang={lang} area={area} cohortId={cohortId} />
        </div>
      </details>
    </section>
  );
}
