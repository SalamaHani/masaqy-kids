import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AdminTicketSummary } from '@masaqy/contracts';
import { Badge, cn } from '@masaqy/ui';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff, myPermissions } from '@/lib/session';
import { AnswerForm, StatusForm } from '../support-forms';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function AdminTicket({
  params,
}: {
  params: Promise<{ lang: string; id: string }>;
}) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !UUID.test(id)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.admin;
  const s = t.support;
  const res = await asStaff<AdminTicketSummary>(`/admin/support/tickets/${id}`);
  if (!res.ok && res.status === 404) notFound();
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;
  const x = res.data;
  // the requester's name and email, for staff who may read user accounts
  const perms = new Set(await myPermissions());
  const who = perms.has('users.read')
    ? await asStaff<{ name: string; email: string }>(`/admin/users/${x.requesterId}`)
    : null;

  return (
    <div className="space-y-6">
      <Link href={`/${lang}/admin/support`} className="font-semibold text-blue-600 hover:underline">
        {t.common.back}
      </Link>
      <div className="space-y-2">
        <p className="text-sm text-ink-muted">#{x.number}</p>
        <h1 className="text-2xl font-bold text-plum-700">{x.subject}</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Badge tone="neutral">{dict.support.categories[x.category]}</Badge>
          <span className="text-ink-muted">{s.requester}:</span>
          <span dir="auto" className="font-semibold">
            {who?.ok ? `${who.data.name} · ${who.data.email}` : x.requesterId.slice(0, 8)}
          </span>
        </div>
      </div>
      <ol className="space-y-3">
        {x.messages?.map((m) => (
          <li
            key={m.id}
            className={cn(
              'max-w-[85%] rounded-2xl p-4',
              m.fromStaff
                ? 'ms-auto bg-plum-50 ring-1 ring-plum-100'
                : 'me-auto bg-white ring-1 ring-line',
            )}
          >
            <p className="mb-1 text-sm font-semibold text-ink-muted">
              {m.fromStaff ? s.staff : s.parent} · {formatDateTime(m.createdAt, lang)}
            </p>
            <p className="whitespace-pre-wrap">{m.body}</p>
          </li>
        ))}
      </ol>
      <div className="space-y-6 rounded-card border border-line bg-white p-5">
        <AnswerForm t={t} lang={lang} id={x.id} />
        <StatusForm t={t} lang={lang} id={x.id} status={x.status} />
      </div>
    </div>
  );
}
