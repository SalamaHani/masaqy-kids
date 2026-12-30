import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatSar, type OrderView } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { formatDate } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asParent } from '@/lib/session';
import { STATUS_TONE } from '../order-ui';

/** Every registration the parent started, newest first. */
export default async function OrdersPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [dict, res] = await Promise.all([getDictionary(lang), asParent<OrderView[]>('/billing/orders')]);
  const t = dict.parent.orders;
  const list = res.ok ? res.data : [];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold text-plum-700">{t.title}</h1>
      {list.length ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-white">
          {list.map((o) => (
            <li key={o.id}>
              <Link
                href={`/${lang}/parent/orders/${o.id}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-paper"
              >
                <span>
                  <span className="block font-semibold">{tr(o.courseName, lang)}</span>
                  <span className="block text-sm text-ink-muted">
                    {o.childName} · {formatDate(o.createdAt, lang)}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  <span className="font-semibold">{formatSar(o.amountHalalas, lang)}</span>
                  <Badge tone={STATUS_TONE[o.status]}>{t.statuses[o.status]}</Badge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-soft">{t.none}</p>
      )}
    </div>
  );
}
