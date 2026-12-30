import type { ReactNode } from 'react';
import { notFound } from 'next/navigation';
import { Download } from 'lucide-react';
import { buttonVariants, Button } from '@masaqy/ui';
import { getDictionary, isLocale } from '@/lib/i18n';
import { formatMoney, formatNumber, lastDay, loadReports, rangeQuery } from '@/lib/reports';
import { myPermissions } from '@/lib/session';

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `r-${title.replace(/\s+/g, '-')}`;
  return (
    <section
      aria-labelledby={id}
      className="space-y-4 rounded-card border border-line bg-white p-5"
    >
      <h2 id={id} className="text-lg font-bold text-plum-700">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Stats({ items }: { items: [string, string][] }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse rounded-xl bg-lilac-50 p-4">
          <dt className="text-sm text-ink-soft">{label}</dt>
          <dd className="text-2xl font-bold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Table({
  head,
  rows,
  empty,
}: {
  head: string[];
  rows: (string | number)[][];
  empty: string;
}) {
  if (!rows.length) return <p className="text-ink-soft">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[32rem] text-start text-sm">
        <thead>
          <tr className="border-b border-line text-ink-soft">
            {head.map((h, i) => (
              <th
                key={h}
                scope="col"
                className={i ? 'p-2 text-end font-semibold' : 'p-2 text-start font-semibold'}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, ri) => (
            <tr key={ri} className="border-b border-line last:border-0">
              {r.map((c, i) =>
                i ? (
                  <td key={i} className="p-2 text-end tabular-nums">
                    {c}
                  </td>
                ) : (
                  <th key={i} scope="row" className="p-2 text-start font-normal">
                    {c}
                  </th>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Reports (§9): enrolments, progress and operations for any period up to 366 days. */
export default async function AdminReports({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const t = (await getDictionary(lang)).admin;
  const s = t.reports;
  if (!(await myPermissions()).includes('reports.read'))
    return <p role="alert">{t.common.noPermission}</p>;
  const query = rangeQuery(sp.from, sp.to);
  const r = await loadReports(query);
  const n = (x: number) => formatNumber(x, lang);
  const any = r.identity ?? r.lms ?? r.billing ?? r.activities ?? r.notifications;
  const from = any?.from.slice(0, 10) ?? '';
  const to = any ? lastDay(any.to) : '';
  const csv = `/api/admin/reports/csv?lang=${lang}${query ? `&${query.slice(1)}` : ''}`;
  const na = <p className="text-ink-soft">{s.unavailable}</p>;
  const statusName = (k: string) => (s.statuses as Record<string, string>)[k] ?? k;
  const orderName = (k: string) => (s.orderStatuses as Record<string, string>)[k] ?? k;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">{s.title}</h1>
        <p className="max-w-[70ch] text-ink-soft">{s.lead}</p>
      </div>

      <form
        method="get"
        className="flex flex-wrap items-end gap-3 rounded-card border border-line bg-white p-4"
      >
        <label className="grid gap-1 text-sm font-semibold">
          {s.from}
          <input
            type="date"
            name="from"
            defaultValue={from}
            required
            className="rounded-lg border border-line px-3 py-2"
          />
        </label>
        <label className="grid gap-1 text-sm font-semibold">
          {s.to}
          <input
            type="date"
            name="to"
            defaultValue={to}
            required
            className="rounded-lg border border-line px-3 py-2"
          />
        </label>
        <Button type="submit">{s.show}</Button>
        {any ? (
          <a href={csv} className={buttonVariants({ intent: 'outline' })} download>
            <Download aria-hidden="true" className="size-4" />
            {s.csv}
          </a>
        ) : null}
      </form>
      {any ? (
        <p className="font-semibold">{s.period.replace('{from}', from).replace('{to}', to)}</p>
      ) : (
        <p role="alert">{s.unavailable}</p>
      )}

      <Section title={s.accounts}>
        {r.identity ? (
          <>
            <Stats
              items={[
                [s.parents, n(r.identity.parents)],
                [s.children, n(r.identity.children)],
                [s.trainers, n(r.identity.trainers)],
                [s.newParents, n(r.identity.newParents)],
                [s.newChildren, n(r.identity.newChildren)],
                [s.activeParents, n(r.identity.activeParents)],
              ]}
            />
            <Table
              head={[s.byAge, s.kids]}
              rows={r.identity.childrenByAge.map((b) => [b.key, n(b.count)])}
              empty={s.noData}
            />
          </>
        ) : (
          na
        )}
      </Section>

      <Section title={s.enrollments}>
        {r.lms ? (
          <>
            <Stats
              items={[
                [s.newEnrollments, n(r.lms.newEnrollments)],
                [s.lessonsCompleted, n(r.lms.lessonsCompleted)],
                [s.certificates, n(r.lms.certificatesIssued)],
                [s.programs, n(r.lms.programs)],
                [s.courses, n(r.lms.coursesPublished)],
                [s.cohorts, n(r.lms.cohortsRunning)],
              ]}
            />
            <Table
              head={[s.enrollments, s.total]}
              rows={r.lms.enrollmentsByStatus.map((e) => [statusName(e.key), n(e.count)])}
              empty={s.noData}
            />
            <Table
              head={[s.course, s.newEnrollments, s.active, s.completed, s.progress]}
              rows={r.lms.courses.map((c) => [
                c.title[lang],
                n(c.enrollments),
                n(c.active),
                n(c.completed),
                `${c.progress}%`,
              ])}
              empty={s.noData}
            />
          </>
        ) : (
          na
        )}
      </Section>

      <Section title={s.attendance}>
        {r.lms ? (
          <Stats
            items={[
              [s.marked, n(r.lms.attendance.marked)],
              [s.present, n(r.lms.attendance.present)],
              [s.late, n(r.lms.attendance.late)],
              [s.absent, n(r.lms.attendance.absent)],
              [s.excused, n(r.lms.attendance.excused)],
              [s.rate, `${r.lms.attendance.rate}%`],
            ]}
          />
        ) : (
          na
        )}
      </Section>

      <Section title={s.payments}>
        {r.billing ? (
          <>
            <Stats
              items={[
                [s.revenue, formatMoney(r.billing.revenue, lang)],
                [s.paidOrders, n(r.billing.paidOrders)],
                [s.refunded, formatMoney(r.billing.refunded, lang)],
              ]}
            />
            <Table
              head={[s.orders, s.total]}
              rows={r.billing.ordersByStatus.map((o) => [orderName(o.key), n(o.count)])}
              empty={s.noData}
            />
            <Table
              head={[s.course, s.paidOrders, s.revenue]}
              rows={r.billing.byCourse.map((c) => [
                c.title[lang],
                n(c.orders),
                formatMoney(c.revenue, lang),
              ])}
              empty={s.noData}
            />
          </>
        ) : (
          na
        )}
      </Section>

      <Section title={s.center}>
        {r.activities ? (
          <>
            <Stats
              items={[
                [s.sessions, n(r.activities.sessions)],
                [s.minutes, n(r.activities.minutes)],
                [s.kids, n(r.activities.children)],
                [s.artworks, n(r.activities.artworksSaved)],
                [s.resultsDone, n(r.activities.resultsDone)],
              ]}
            />
            <Table
              head={[s.app, s.sessions, s.minutes, s.kids]}
              rows={r.activities.byActivity.map((a) => [
                a.slug,
                n(a.sessions),
                n(a.minutes),
                n(a.children),
              ])}
              empty={s.noData}
            />
          </>
        ) : (
          na
        )}
      </Section>

      <Section title={s.messages}>
        {r.notifications ? (
          <Stats
            items={[
              [s.emailsSent, n(r.notifications.emailsSent)],
              [s.emailsFailed, n(r.notifications.emailsFailed)],
              [s.emailsPending, n(r.notifications.emailsPending)],
              [s.inApp, n(r.notifications.inAppCreated)],
            ]}
          />
        ) : (
          na
        )}
      </Section>
    </div>
  );
}
