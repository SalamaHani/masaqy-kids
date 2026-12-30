import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatSar, type OrderView } from '@masaqy/contracts';
import { Badge, Button, buttonVariants, cn } from '@masaqy/ui';
import { PrintButton } from '@/components/trainer/print-button';
import { tr } from '@/lib/cms';
import { formatDate, formatDateTime, formatTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asParent } from '@/lib/session';
import { refreshOrderAction } from '../../actions';
import { CancelOrderForm } from '../../forms';
import { STATUS_TONE } from '../../order-ui';

type Props = { params: Promise<{ lang: string; id: string }> };

/**
 * One order (requirements §10, steps 8–10): the result after Moyasar's page, and the receipt.
 * An unpaid order is checked with Moyasar on every visit, so the page shows the real outcome
 * even if Moyasar's notification has not arrived yet.
 */
export default async function OrderPage({ params }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const dict = await getDictionary(lang);
  let res = await asParent<OrderView>(`/billing/orders/${id}`);
  if (!res.ok) notFound();
  if (res.data.status === 'PENDING') {
    const fresh = await asParent<OrderView>(`/billing/orders/${id}/refresh`, { method: 'POST' });
    if (fresh.ok) res = fresh;
  }
  const o = res.data;
  const t = dict.parent.orders;
  const reason = o.statusReason ? (t.reasons as Record<string, string>)[o.statusReason] ?? o.statusReason : '';
  const banner = {
    PAID: { tone: 'bg-success-bg text-success', title: t.paidTitle.replace('{name}', o.childName), body: t.paidBody },
    PENDING: {
      tone: 'bg-warning-bg text-ink',
      title: t.pendingTitle,
      body: t.pendingBody.replace('{time}', formatTime(o.expiresAt, lang)),
    },
    FAILED: { tone: 'bg-danger-bg text-danger', title: t.failedTitle, body: reason },
    CANCELLED: { tone: 'bg-paper text-ink', title: t.cancelledTitle, body: reason },
    REFUNDED: { tone: 'bg-paper text-ink', title: t.refundedTitle, body: reason },
  }[o.status];
  const rows = [
    { label: t.number, value: o.number },
    { label: t.child, value: o.childName },
    { label: t.course, value: tr(o.courseName, lang) },
    { label: t.program, value: tr(o.programName, lang) },
    { label: t.starts, value: o.cohortStartsAt ? formatDate(o.cohortStartsAt, lang) : null },
    { label: t.amount, value: formatSar(o.amountHalalas, lang) },
    { label: t.method, value: t.methods[o.provider] },
    { label: t.date, value: formatDateTime(o.createdAt, lang) },
    { label: t.paidAt, value: o.paidAt ? formatDateTime(o.paidAt, lang) : null },
  ].filter((r): r is { label: string; value: string } => Boolean(r.value));

  return (
    <div className="space-y-6">
      <Link href={`/${lang}/parent/orders`} className="font-medium text-blue-600 hover:underline print:hidden">
        {t.back}
      </Link>
      <div role="status" className={cn('space-y-1 rounded-card p-5 print:hidden', banner.tone)}>
        <p className="text-xl font-bold">{banner.title}</p>
        {banner.body ? <p>{banner.body}</p> : null}
      </div>

      {o.status === 'PENDING' ? (
        <div className="flex flex-wrap items-start gap-3 print:hidden">
          {o.checkoutUrl ? (
            <a href={o.checkoutUrl} className={buttonVariants({ size: 'lg' })}>
              {t.payNow}
            </a>
          ) : null}
          <form action={refreshOrderAction}>
            <input type="hidden" name="lang" value={lang} />
            <input type="hidden" name="orderId" value={o.id} />
            <Button type="submit" size="lg" intent="outline">
              {t.check}
            </Button>
          </form>
          <CancelOrderForm t={dict.parent} lang={lang} orderId={o.id} />
        </div>
      ) : null}
      {o.status === 'FAILED' || o.status === 'CANCELLED' ? (
        <Link href={`/${lang}/parent/enroll/${o.cohortId}`} className={cn(buttonVariants(), 'print:hidden')}>
          {t.tryAgain}
        </Link>
      ) : null}

      <section aria-labelledby="receipt" className="space-y-4 rounded-card border border-line bg-white p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 id="receipt" className="text-2xl font-bold text-plum-700">
            {o.status === 'PAID' ? t.receipt : t.title}
          </h1>
          <Badge tone={STATUS_TONE[o.status]}>{t.statuses[o.status]}</Badge>
        </div>
        <dl className="grid gap-3 sm:grid-cols-2">
          {rows.map((r) => (
            <div key={r.label} className="rounded-xl bg-paper p-3">
              <dt className="text-sm text-ink-muted">{r.label}</dt>
              <dd className="font-semibold">{r.value}</dd>
            </div>
          ))}
        </dl>
        {o.status === 'PAID' ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-ink-muted">{t.receiptNote}</p>
            <PrintButton label={t.print} />
          </div>
        ) : null}
      </section>
    </div>
  );
}
