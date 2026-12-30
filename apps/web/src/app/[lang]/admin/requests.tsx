import Link from 'next/link';
import { notFound } from 'next/navigation';
import { REQUEST_STATUSES } from '@masaqy/contracts';
import { Badge, cn } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { RequestUpdateForm } from './admin-forms';

export type RequestKind = 'partnerships' | 'messages';

interface Row {
  id: string;
  status: 'NEW' | 'IN_PROGRESS' | 'CLOSED';
  createdAt: string;
  notes: string | null;
  [key: string]: unknown;
}

const tone = { NEW: 'warning', IN_PROGRESS: 'blue', CLOSED: 'neutral' } as const;

function fmt(lang: Locale) {
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export async function RequestsList({
  kind,
  lang,
  t,
  forms,
  status,
  cursor,
}: {
  kind: RequestKind;
  lang: Locale;
  t: Dictionary['admin'];
  forms: Dictionary['forms'];
  status?: string;
  cursor?: string;
}) {
  const filter = REQUEST_STATUSES.includes(status as never) ? status : undefined;
  const qs = new URLSearchParams({
    take: '25',
    ...(filter ? { status: filter } : {}),
    ...(cursor && /^[0-9a-f-]{36}$/.test(cursor) ? { cursor } : {}),
  });
  const res = await asStaff<{ items: Row[]; nextCursor: string | null }>(
    `/admin/forms/${kind}?${qs}`,
  );
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;
  const base = `/${lang}/admin/${kind}`;
  const f = fmt(lang);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-plum-700">
        {kind === 'partnerships' ? t.nav.partnerships : t.nav.messages}
      </h1>
      <nav aria-label={t.requests.status} className="flex flex-wrap gap-2">
        {[undefined, ...REQUEST_STATUSES].map((s) => (
          <Link
            key={s ?? 'all'}
            href={s ? `${base}?status=${s}` : base}
            aria-current={filter === s ? 'page' : undefined}
            className={cn(
              'rounded-full px-3 py-1 text-sm font-medium',
              filter === s ? 'bg-plum-600 text-white' : 'bg-white text-ink-soft hover:bg-plum-50',
            )}
          >
            {s ? t.requests.statuses[s] : t.requests.all}
          </Link>
        ))}
      </nav>
      {res.data.items.length ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-white">
          {res.data.items.map((r) => (
            <li key={r.id}>
              <Link
                href={`${base}/${r.id}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-paper"
              >
                <span className="min-w-0">
                  <span className="block font-semibold">
                    {String(kind === 'partnerships' ? r.institutionName : r.name)}
                  </span>
                  <span className="block text-sm text-ink-muted">
                    {kind === 'partnerships'
                      ? `${forms.partnership.types[r.institutionType as keyof typeof forms.partnership.types]} · ${String(r.city)}`
                      : forms.contact.topics[r.topic as keyof typeof forms.contact.topics]}
                  </span>
                </span>
                <span className="flex items-center gap-2 text-sm text-ink-muted">
                  <Badge tone={tone[r.status]}>{t.requests.statuses[r.status]}</Badge>
                  <time dateTime={r.createdAt}>{f.format(new Date(r.createdAt))}</time>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted">{t.common.empty}</p>
      )}
      {res.data.nextCursor ? (
        <Link
          href={`${base}?${new URLSearchParams({ ...(filter ? { status: filter } : {}), cursor: res.data.nextCursor })}`}
          className="font-medium text-blue-600 hover:underline"
        >
          {t.common.loadMore}
        </Link>
      ) : null}
    </div>
  );
}

export async function RequestDetail({
  kind,
  id,
  lang,
  t,
  forms,
}: {
  kind: RequestKind;
  id: string;
  lang: Locale;
  t: Dictionary['admin'];
  forms: Dictionary['forms'];
}) {
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const res = await asStaff<Row>(`/admin/forms/${kind}/${id}`);
  if (!res.ok) notFound();
  const r = res.data;
  const p = forms.partnership;
  const c = forms.contact;

  const rows: [string, string, boolean?][] =
    kind === 'partnerships'
      ? [
          [p.institutionName, String(r.institutionName)],
          [p.institutionType, p.types[r.institutionType as keyof typeof p.types]],
          [p.city, String(r.city)],
          [p.contactName, String(r.contactName)],
          [p.phone, String(r.phone), true],
          [p.email, String(r.email), true],
          [p.approxChildren, String(r.approxChildren)],
          [
            p.ageGroups,
            (r.ageGroups as string[]).map((a) => p.ages[a as keyof typeof p.ages]).join('، '),
          ],
          [p.programType, String(r.programType)],
        ]
      : [
          [c.name, String(r.name)],
          [c.email, String(r.email), true],
          [c.phone, r.phone ? String(r.phone) : '—', true],
          [c.topic, c.topics[r.topic as keyof typeof c.topics]],
        ];

  return (
    <div className="space-y-6">
      <Link
        href={`/${lang}/admin/${kind}`}
        className="text-sm font-medium text-blue-600 hover:underline"
      >
        {t.common.back}
      </Link>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="space-y-4 rounded-card border border-line bg-white p-5">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[12rem_1fr]">
            {rows.map(([label, value, ltr]) => (
              <div key={label} className="contents">
                <dt className="text-sm text-ink-muted">{label}</dt>
                <dd
                  dir={ltr ? 'ltr' : undefined}
                  className={cn('font-medium', ltr && 'text-start')}
                >
                  {value}
                </dd>
              </div>
            ))}
            <dt className="text-sm text-ink-muted">{t.requests.received}</dt>
            <dd>
              <time dateTime={r.createdAt}>{fmt(lang).format(new Date(r.createdAt))}</time>
            </dd>
          </dl>
          <div>
            <p className="mb-1 text-sm text-ink-muted">
              {kind === 'partnerships' ? p.message : c.message}
            </p>
            <p className="rounded-xl bg-paper p-3 whitespace-pre-line">{String(r.message)}</p>
          </div>
        </section>
        <section className="rounded-card border border-line bg-white p-5">
          <RequestUpdateForm
            t={t}
            lang={lang}
            kind={kind}
            id={r.id}
            status={r.status}
            notes={r.notes}
          />
        </section>
      </div>
    </div>
  );
}
