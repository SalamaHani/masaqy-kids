import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { TicketView } from '@masaqy/contracts';
import { Badge, Button, cn } from '@masaqy/ui';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asParent } from '@/lib/session';
import { closeTicketAction } from '../actions';
import { StatusBadge } from '../status-badge';
import { ReplyForm } from '../support-forms';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function Ticket({
  params,
}: {
  params: Promise<{ lang: string; id: string }>;
}) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !UUID.test(id)) notFound();
  const t = (await getDictionary(lang)).support;
  const res = await asParent<TicketView>(`/support/tickets/${id}`);
  if (!res.ok) notFound();
  const x = res.data;

  return (
    <div className="space-y-6">
      <Link
        href={`/${lang}/parent/support`}
        className="font-semibold text-blue-600 hover:underline"
      >
        {t.back}
      </Link>
      <div className="space-y-2">
        <p className="text-sm text-ink-muted">{t.number.replace('{n}', String(x.number))}</p>
        <h1 className="text-2xl font-bold text-plum-700">{x.subject}</h1>
        <div className="flex flex-wrap gap-2">
          <Badge tone="neutral">{t.categories[x.category]}</Badge>
          <StatusBadge status={x.status} label={t.statuses[x.status]} />
        </div>
      </div>
      <ol className="space-y-3">
        {x.messages.map((m) => (
          <li
            key={m.id}
            className={cn(
              'max-w-[85%] rounded-2xl p-4',
              m.fromStaff
                ? 'me-auto bg-plum-50 ring-1 ring-plum-100'
                : 'ms-auto bg-white ring-1 ring-line',
            )}
          >
            <p className="mb-1 text-sm font-semibold text-ink-muted">
              {m.fromStaff ? t.team : t.you} · {formatDateTime(m.createdAt, lang)}
            </p>
            <p className="whitespace-pre-wrap">{m.body}</p>
          </li>
        ))}
      </ol>
      {x.status === 'CLOSED' ? <p className="text-ink-muted">{t.closedHint}</p> : null}
      <ReplyForm t={t} lang={lang} id={x.id} />
      {x.status !== 'CLOSED' ? (
        <form action={closeTicketAction}>
          <input type="hidden" name="lang" value={lang} />
          <input type="hidden" name="id" value={x.id} />
          <Button type="submit" intent="outline">
            {t.close}
          </Button>
        </form>
      ) : null}
    </div>
  );
}
