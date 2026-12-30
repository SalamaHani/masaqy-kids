import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import {
  Award,
  Bell,
  BookOpenCheck,
  CalendarClock,
  CreditCard,
  LifeBuoy,
  Lightbulb,
  UserCheck,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import type { NotificationKind, NotificationPage } from '@masaqy/contracts';
import { Badge, Button, buttonVariants, Card, cn } from '@masaqy/ui';
import { BrandHeader } from '@/components/brand-header';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asParent, currentUser } from '@/lib/session';
import { markAllReadAction, openNotificationAction } from './actions';

export const metadata: Metadata = { robots: { index: false, follow: false } };

const ICONS: Record<NotificationKind, LucideIcon> = {
  PAYMENT: CreditCard,
  ENROLLMENT: UserCheck,
  CERTIFICATE: Award,
  PROJECT: Lightbulb,
  HOMEWORK: BookOpenCheck,
  ATTENDANCE: UserX,
  REMINDER: CalendarClock,
  SUPPORT: LifeBuoy,
};

const TONES: Record<NotificationKind, string> = {
  PAYMENT: 'bg-aqua-400/15 text-aqua-500',
  ENROLLMENT: 'bg-plum-100 text-plum-700',
  CERTIFICATE: 'bg-sun-300/40 text-sun-700',
  PROJECT: 'bg-lilac-100 text-violet-600',
  HOMEWORK: 'bg-blue-600/10 text-blue-600',
  ATTENDANCE: 'bg-plum-50 text-plum-600',
  REMINDER: 'bg-violet-600/10 text-violet-800',
  SUPPORT: 'bg-success-bg text-success',
};

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ cursor?: string }>;
};

/** The signed-in adult's inbox: newest first, unread highlighted, opening one marks it read. */
export default async function NotificationsPage({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { cursor } = await searchParams;
  const [dict, me] = await Promise.all([getDictionary(lang), currentUser()]);
  if (!me) redirect(`/${lang}/login?next=/${lang}/account/notifications`);
  const t = dict.notifications;
  const safeCursor = cursor && /^[0-9a-f-]{36}$/.test(cursor) ? cursor : undefined;
  const res = await asParent<NotificationPage>(
    `/notifications?limit=20${safeCursor ? `&cursor=${safeCursor}` : ''}`,
  );

  return (
    <>
      <BrandHeader lang={lang} t={dict} />
      <main data-surface="parent" className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="flex items-center gap-3 text-3xl font-bold text-plum-700">
              <Bell aria-hidden="true" className="size-7" />
              {t.title}
              {res.ok && res.data.unread ? (
                <Badge aria-label={t.bellUnread.replace('{n}', String(res.data.unread))}>
                  {res.data.unread}
                </Badge>
              ) : null}
            </h1>
            <p className="mt-2 text-ink-soft">{t.lead}</p>
          </div>
          {res.ok && res.data.unread ? (
            <form action={markAllReadAction}>
              <input type="hidden" name="lang" value={lang} />
              <Button type="submit" intent="outline" size="sm">
                {t.markAll}
              </Button>
            </form>
          ) : null}
        </div>

        {!res.ok ? (
          <Card className="mt-8 text-ink-soft" role="alert">
            {t.error}
          </Card>
        ) : res.data.items.length === 0 ? (
          <Card className="mt-8 flex flex-col items-center gap-3 py-12 text-center text-ink-soft">
            <span className="flex size-14 items-center justify-center rounded-full bg-plum-50 text-plum-600">
              <Bell aria-hidden="true" className="size-7" />
            </span>
            {safeCursor ? t.newest : t.empty}
          </Card>
        ) : (
          <ul className="mt-8 space-y-3">
            {res.data.items.map((n) => {
              const Icon = ICONS[n.kind];
              const unread = !n.readAt;
              return (
                <li key={n.id}>
                  <form action={openNotificationAction}>
                    <input type="hidden" name="lang" value={lang} />
                    <input type="hidden" name="id" value={n.id} />
                    <input type="hidden" name="link" value={n.link ?? ''} />
                    <button
                      type="submit"
                      className={cn(
                        'group flex w-full items-start gap-4 rounded-2xl border p-4 text-start transition-all hover:-translate-y-0.5 hover:shadow-lg hover:shadow-plum-900/5 focus-visible:ring-4 focus-visible:ring-aqua-400 focus-visible:outline-none',
                        unread ? 'border-plum-200 bg-white' : 'border-line bg-white/60',
                      )}
                    >
                      <span
                        className={cn(
                          'flex size-11 shrink-0 items-center justify-center rounded-xl',
                          TONES[n.kind],
                        )}
                      >
                        <Icon aria-hidden="true" className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                          <span className="font-semibold">{t.kinds[n.kind]}</span>
                          <span aria-hidden="true">·</span>
                          <time dateTime={n.createdAt}>{formatDateTime(n.createdAt, lang)}</time>
                          {unread ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-plum-600">
                              <span
                                aria-hidden="true"
                                className="size-2 rounded-full bg-plum-600"
                              />
                              {t.unread}
                            </span>
                          ) : null}
                        </span>
                        <span
                          className={cn(
                            'mt-1 block text-base',
                            unread ? 'font-bold text-ink' : 'font-semibold text-ink-soft',
                          )}
                        >
                          {n.title[lang]}
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed text-ink-soft">
                          {n.body[lang]}
                        </span>
                      </span>
                      <span className="sr-only">{n.link ? t.open : t.markRead}</span>
                    </button>
                  </form>
                </li>
              );
            })}
          </ul>
        )}

        {res.ok && (res.data.nextCursor || safeCursor) ? (
          <nav className="mt-6 flex flex-wrap gap-3">
            {safeCursor ? (
              <Link
                href={`/${lang}/account/notifications`}
                className={buttonVariants({ intent: 'ghost', size: 'sm' })}
              >
                {t.newest}
              </Link>
            ) : null}
            {res.data.nextCursor ? (
              <Link
                href={`/${lang}/account/notifications?cursor=${res.data.nextCursor}`}
                className={buttonVariants({ intent: 'soft', size: 'sm' })}
              >
                {t.older}
              </Link>
            ) : null}
          </nav>
        ) : null}
      </main>
    </>
  );
}
