import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatSar, ORDER_STATUSES, type AdminOrderView, type OrderStatus } from '@masaqy/contracts';
import { Badge, Button, cn, Input } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff, myPermissions } from '@/lib/session';
import { STATUS_TONE } from '../../parent/order-ui';
import { RefundForm } from '../payment-forms';

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ status?: string; q?: string }>;
};

/** Registration orders for staff with payments.read; refunds need payments.refund. */
export default async function AdminPayments({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const sp = await searchParams;
  const status = ORDER_STATUSES.find((s) => s === sp.status) as OrderStatus | undefined;
  const q = (sp.q ?? '').trim().slice(0, 40);
  const query = new URLSearchParams({ ...(status ? { status } : {}), ...(q ? { q } : {}) });
  const [dict, res, perms] = await Promise.all([
    getDictionary(lang),
    asStaff<AdminOrderView[]>(`/admin/billing/orders?${query}`),
    myPermissions(),
  ]);
  const t = dict.admin;
  if (!res.ok) return <p role="alert">{res.status === 403 ? t.common.noPermission : t.common.error}</p>;
  const p = t.payments;
  const st = dict.parent.orders.statuses;
  const canRefund = perms.includes('payments.refund');
  const tab = (s: OrderStatus | undefined, label: string) => (
    <li key={s ?? 'all'}>
      <Link
        href={`/${lang}/admin/payments${s ? `?status=${s}` : ''}`}
        aria-current={s === status ? 'page' : undefined}
        className={cn(
          'inline-block rounded-full px-4 py-2 text-sm font-medium',
          s === status ? 'bg-plum-600 text-white' : 'bg-white ring-1 ring-line hover:bg-plum-50',
        )}
      >
        {label}
      </Link>
    </li>
  );

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">{p.title}</h1>
        <p className="text-ink-soft">{p.intro}</p>
      </header>
      <nav aria-label={p.title}>
        <ul className="flex flex-wrap gap-2">
          {tab(undefined, p.all)}
          {ORDER_STATUSES.map((s) => tab(s, st[s]))}
        </ul>
      </nav>
      <form method="get" className="flex flex-wrap items-center gap-2">
        {status ? <input type="hidden" name="status" value={status} /> : null}
        <label htmlFor="q" className="sr-only">
          {p.search}
        </label>
        <Input id="q" name="q" defaultValue={q} placeholder={p.search} className="max-w-sm" />
        <Button type="submit" size="sm" intent="outline">
          {p.searchButton}
        </Button>
      </form>
      {res.data.length ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-white">
          {res.data.map((o) => (
            <li key={o.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  <span className="block font-semibold">
                    {tr(o.courseName, lang)} · {o.childName}
                  </span>
                  <span className="block text-sm text-ink-muted">
                    {formatDateTime(o.createdAt, lang)}
                    {o.number ? (
                      <>
                        {' · '}
                        <span dir="ltr">{o.number}</span>
                      </>
                    ) : null}
                    {o.statusReason ? ` · ${(dict.parent.orders.reasons as Record<string, string>)[o.statusReason] ?? o.statusReason}` : ''}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold">{formatSar(o.amountHalalas, lang)}</span>
                  <Badge tone={STATUS_TONE[o.status]}>{st[o.status]}</Badge>
                </span>
              </div>
              {o.providerPaymentId ? (
                <p className="text-xs text-ink-muted" dir="ltr">
                  {p.payment.replace('{id}', o.providerPaymentId)}
                </p>
              ) : null}
              {canRefund && o.status === 'PAID' ? <RefundForm t={t} lang={lang} id={o.id} /> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted">{p.none}</p>
      )}
    </div>
  );
}
