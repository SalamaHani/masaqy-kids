import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TICKET_STATUSES, type AdminTicketSummary, type TicketStatus } from '@masaqy/contracts';
import { Badge, cn } from '@masaqy/ui';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';

const TONE = { OPEN: 'sun', ANSWERED: 'success', CLOSED: 'neutral' } as const;

/** Support tickets (§12): newest activity first, filtered by status. */
export default async function AdminSupport({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ status?: string; cursor?: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const status = TICKET_STATUSES.includes(sp.status as TicketStatus)
    ? (sp.status as TicketStatus)
    : undefined;
  const cursor = sp.cursor && /^[0-9a-f-]{36}$/.test(sp.cursor) ? sp.cursor : undefined;
  const t = (await getDictionary(lang)).admin;
  const s = t.support;
  const qs = new URLSearchParams({
    take: '25',
    ...(status ? { status } : {}),
    ...(cursor ? { cursor } : {}),
  });
  const [list, counts] = await Promise.all([
    asStaff<{ items: AdminTicketSummary[]; nextCursor: string | null }>(
      `/admin/support/tickets?${qs}`,
    ),
    asStaff<Record<TicketStatus, number>>('/admin/support/tickets/counts'),
  ]);
  if (!list.ok) return <p role="alert">{t.common.noPermission}</p>;
  const base = `/${lang}/admin/support`;
  const support = (await getDictionary(lang)).support;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">{s.title}</h1>
        <p className="text-ink-soft">{s.lead}</p>
      </div>
      <nav aria-label={s.status}>
        <ul className="flex flex-wrap gap-2">
          {[undefined, ...TICKET_STATUSES].map((x) => (
            <li key={x ?? 'all'}>
              <Link
                href={x ? `${base}?status=${x}` : base}
                aria-current={status === x ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-9 items-center rounded-full px-3 text-sm font-semibold ring-1',
                  status === x ? 'bg-plum-600 text-white ring-plum-600' : 'bg-white ring-line',
                )}
              >
                {x ? `${s.statuses[x]}${counts.ok ? ` (${counts.data[x]})` : ''}` : s.all}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {list.data.items.length ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-white">
          {list.data.items.map((x) => (
            <li key={x.id}>
              <Link
                href={`${base}/${x.id}`}
                className="flex flex-wrap items-center gap-3 p-4 hover:bg-plum-50"
              >
                <span className="text-sm text-ink-muted">#{x.number}</span>
                <span className="min-w-0 flex-1 font-semibold">{x.subject}</span>
                <Badge tone="neutral">{support.categories[x.category]}</Badge>
                <Badge tone={TONE[x.status]}>{s.statuses[x.status]}</Badge>
                <span className="text-sm text-ink-muted">
                  {formatDateTime(x.lastMessageAt, lang)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-card border border-line bg-white p-6">{s.empty}</p>
      )}
      {list.data.nextCursor ? (
        <Link
          href={`${base}?${new URLSearchParams({ ...(status ? { status } : {}), cursor: list.data.nextCursor })}`}
          className="font-semibold text-blue-600 hover:underline"
        >
          {t.common.loadMore}
        </Link>
      ) : null}
    </div>
  );
}
