import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { getDictionary, isLocale } from '@/lib/i18n';
import { formatMoney, formatNumber, loadReports } from '@/lib/reports';
import { myPermissions } from '@/lib/session';

/** The admin dashboard (§9): indicators for the last 30 days and what is waiting for the team. */
export default async function AdminHome({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).admin;
  const h = t.home;
  const perms = new Set(await myPermissions());
  const r = perms.has('reports.read') ? await loadReports('') : null;
  const base = `/${lang}/admin`;
  const n = (x: number) => formatNumber(x, lang);

  const kpis = r
    ? [
        r.identity && { label: h.parents, value: n(r.identity.parents) },
        r.identity && { label: h.children, value: n(r.identity.children) },
        r.lms && { label: h.newEnrollments, value: n(r.lms.newEnrollments) },
        r.billing && { label: h.revenue, value: formatMoney(r.billing.revenue, lang) },
        r.lms && { label: h.attendanceRate, value: `${r.lms.attendance.rate}%` },
        r.activities && { label: h.centerChildren, value: n(r.activities.children) },
      ].filter((x): x is { label: string; value: string } => Boolean(x))
    : [];

  // what is waiting for someone, linked to where it is handled
  const p = r?.lms?.pending;
  const alerts = [
    p &&
      perms.has('support.manage') && {
        n: p.openTickets,
        label: h.openTickets,
        href: `${base}/support?status=OPEN`,
      },
    p &&
      perms.has('support.manage') && {
        n: p.newMessages,
        label: h.newMessages,
        href: `${base}/messages?status=NEW`,
      },
    p &&
      perms.has('partnerships.manage') && {
        n: p.newPartnerships,
        label: h.newPartnerships,
        href: `${base}/partnerships?status=NEW`,
      },
    p &&
      perms.has('gallery.moderate') && {
        n: p.projectsToReview,
        label: h.projectsToReview,
        href: `${base}/gallery`,
      },
    p && { n: p.submissionsToReview, label: h.submissionsToReview, href: null },
    r?.billing && {
      n: r.billing.pending.unconfirmedSeats,
      label: h.unconfirmedSeats,
      href: `${base}/payments`,
    },
    r?.notifications && { n: r.notifications.emailsFailed, label: h.emailsFailed, href: null },
    (p || r?.billing) && {
      n: (p?.stuckEvents ?? 0) + (r?.billing?.pending.stuckEvents ?? 0),
      label: h.stuckEvents,
      href: null,
    },
  ].filter(
    (x): x is { n: number; label: string; href: string | null } =>
      Boolean(x) && (x as { n: number }).n > 0,
  );

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">{t.nav.home}</h1>
        <p className="max-w-[70ch] text-ink-soft">{h.intro}</p>
      </div>

      {kpis.length ? (
        <section aria-labelledby="kpis" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="kpis" className="text-lg font-bold">
              {h.kpis}
            </h2>
            <Link href={`${base}/reports`} className="font-semibold text-blue-600 hover:underline">
              {h.reportsLink}
            </Link>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {kpis.map((k) => (
              <div
                key={k.label}
                className="flex flex-col-reverse rounded-card border border-line bg-white p-5"
              >
                <dt className="mt-1 text-ink-soft">{k.label}</dt>
                <dd className="text-3xl font-bold text-plum-700">{k.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {r ? (
        <section aria-labelledby="alerts" className="space-y-3">
          <h2 id="alerts" className="text-lg font-bold">
            {h.alerts}
          </h2>
          {alerts.length ? (
            <ul className="divide-y divide-line rounded-card border border-line bg-white">
              {alerts.map((a) => {
                const body = (
                  <>
                    <AlertTriangle aria-hidden="true" className="size-5 shrink-0 text-sun-700" />
                    <span className="flex-1">{a.label}</span>
                    <span className="text-xl font-bold text-plum-700">{n(a.n)}</span>
                  </>
                );
                return (
                  <li key={a.label}>
                    {a.href ? (
                      <Link href={a.href} className="flex items-center gap-3 p-4 hover:bg-plum-50">
                        {body}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 p-4">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="flex items-center gap-2 rounded-card border border-line bg-white p-4 text-success">
              <CheckCircle2 aria-hidden="true" className="size-5" />
              {h.noAlerts}
            </p>
          )}
        </section>
      ) : null}
    </div>
  );
}
