import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AdminCohort } from '@masaqy/contracts';
import { Badge, buttonVariants } from '@masaqy/ui';
import { AvailabilityBadge } from '@/components/catalog/catalog-ui';
import { tr } from '@/lib/cms';
import { formatDate } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ courseId?: string }> };

export default async function AdminCohorts({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { courseId } = await searchParams;
  const valid = courseId && /^[0-9a-f-]{36}$/.test(courseId) ? courseId : undefined;
  const dict = await getDictionary(lang);
  const t = dict.admin;
  const c = t.cohorts;
  const res = await asStaff<AdminCohort[]>(
    `/admin/catalog/cohorts${valid ? `?courseId=${valid}` : ''}`,
  );
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-plum-700">
          {valid && res.data[0]
            ? `${c.cohortsOfCourse}: ${tr(res.data[0].course.name, lang)}`
            : t.nav.cohorts}
        </h1>
        <Link
          href={`/${lang}/admin/cohorts/new${valid ? `?courseId=${valid}` : ''}`}
          className={buttonVariants({ size: 'sm' })}
        >
          {c.newCohort}
        </Link>
      </div>
      {res.data.length ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-white">
          {res.data.map((h) => (
            <li key={h.id}>
              <Link
                href={`/${lang}/admin/cohorts/${h.id}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-paper"
              >
                <span>
                  <span className="block font-semibold">{tr(h.course.name, lang)}</span>
                  <span className="block text-sm text-ink-muted">
                    {formatDate(h.startsAt, lang)} · {h.trainerName ?? c.noTrainer}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                  {c.seats
                    .replace('{taken}', String(h.seatsTaken))
                    .replace('{total}', String(h.capacity))}
                  {h.status === 'CANCELLED' ? (
                    <Badge tone="warning">{c.statuses.CANCELLED}</Badge>
                  ) : (
                    <AvailabilityBadge t={dict.catalog} value={h.availability} />
                  )}
                  <Badge tone={h.published ? 'success' : 'warning'}>
                    {h.published ? t.common.published : t.common.draft}
                  </Badge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted">{c.none}</p>
      )}
    </div>
  );
}
