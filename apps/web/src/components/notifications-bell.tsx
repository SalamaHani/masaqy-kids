import Link from 'next/link';
import { Bell } from 'lucide-react';
import type { Dictionary, Locale } from '@/lib/i18n';
import { asParent } from '@/lib/session';

/**
 * Header bell with the unread count. Server-rendered: wrap it in <Suspense> so a slow
 * notifications service never holds up the page; if it is down the bell simply shows no count.
 */
export async function NotificationsBell({
  lang,
  t,
}: {
  lang: Locale;
  t: Dictionary['notifications'];
}) {
  const res = await asParent<{ unread: number }>('/notifications/unread-count');
  const unread = res.ok ? res.data.unread : 0;
  const label = unread ? t.bellUnread.replace('{n}', String(unread)) : t.bell;
  return (
    <Link
      href={`/${lang}/account/notifications`}
      aria-label={label}
      title={label}
      className="relative flex size-10 items-center justify-center rounded-full text-ink-soft transition-colors hover:bg-plum-50 hover:text-plum-700 focus-visible:ring-4 focus-visible:ring-aqua-400 focus-visible:outline-none"
    >
      <Bell aria-hidden="true" className="size-5" />
      {unread ? (
        <span className="absolute -end-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-plum-600 px-1 text-[11px] leading-none font-bold text-white ring-2 ring-white">
          {unread > 99 ? '99+' : unread}
        </span>
      ) : null}
    </Link>
  );
}

/** Same size as the bell, so the header does not jump while it loads. */
export function NotificationsBellFallback() {
  return <span aria-hidden="true" className="block size-10" />;
}
