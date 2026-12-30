import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { TicketSummary } from '@masaqy/contracts';
import { Badge, Card } from '@masaqy/ui';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asParent } from '@/lib/session';
import { getChildren } from '../data';
import { StatusBadge } from './status-badge';
import { NewTicketForm } from './support-forms';

/** Support tickets (requirements §12, Step 20): ask the team, read the answers. */
export default async function Support({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).support;
  const [res, kids] = await Promise.all([
    asParent<TicketSummary[]>('/support/tickets'),
    getChildren().catch(() => []),
  ]);
  const tickets = res.ok ? res.data : [];

  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-bold text-plum-700">{t.title}</h1>
        <p className="max-w-[65ch] text-ink-soft">{t.lead}</p>
      </div>
      <section aria-labelledby="mine" className="space-y-3">
        <h2 id="mine" className="text-xl font-bold">
          {t.mine}
        </h2>
        {tickets.length ? (
          <ul className="divide-y divide-line rounded-card border border-line bg-white">
            {tickets.map((x) => (
              <li key={x.id}>
                <Link
                  href={`/${lang}/parent/support/${x.id}`}
                  className="flex flex-wrap items-center gap-3 p-4 hover:bg-plum-50"
                >
                  <span className="text-sm text-ink-muted">#{x.number}</span>
                  <span className="min-w-0 flex-1 font-semibold">{x.subject}</span>
                  <Badge tone="neutral">{t.categories[x.category]}</Badge>
                  <StatusBadge status={x.status} label={t.statuses[x.status]} />
                  <span className="text-sm text-ink-muted">
                    {formatDateTime(x.lastMessageAt, lang)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-muted">{t.empty}</p>
        )}
      </section>
      <Card className="space-y-4">
        <h2 className="text-xl font-bold">{t.new}</h2>
        <NewTicketForm
          t={t}
          lang={lang}
          kids={kids.map((k) => ({ id: k.id, name: k.displayName }))}
        />
      </Card>
    </div>
  );
}
