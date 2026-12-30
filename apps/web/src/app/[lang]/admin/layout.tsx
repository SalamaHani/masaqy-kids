import Image from 'next/image';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { Button } from '@masaqy/ui';
import { LanguageSwitch } from '@/components/language-switch';
import { NotificationsBell, NotificationsBellFallback } from '@/components/notifications-bell';
import { getDictionary, isLocale } from '@/lib/i18n';
import { currentUser, myPermissions } from '@/lib/session';
import { logoutAction } from '../(auth)/actions';
import { ParentNav } from '../parent/parent-nav';

export const metadata = { robots: { index: false, follow: false } };

/** Staff dashboard frame (dense "staff" surface). Menu items follow the user's permissions. */
export default async function AdminLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const me = await currentUser();
  if (!me) redirect(`/${lang}/login?next=/${lang}/admin`);
  if (!me.roles.includes('ADMIN')) redirect(`/${lang}/account`);
  const perms = new Set(await myPermissions());
  const t = dict.admin.nav;
  const base = `/${lang}/admin`;

  const items = [
    { href: base, label: t.home, exact: true, show: true },
    { href: `${base}/pages`, label: t.pages, show: perms.has('cms.manage') },
    { href: `${base}/programs`, label: t.programs, show: perms.has('catalog.manage') },
    { href: `${base}/courses`, label: t.courses, show: perms.has('catalog.manage') },
    { href: `${base}/cohorts`, label: t.cohorts, show: perms.has('catalog.manage') },
    { href: `${base}/team`, label: t.team, show: perms.has('users.read') },
    { href: `${base}/gallery`, label: t.gallery, show: perms.has('gallery.moderate') },
    { href: `${base}/certificates`, label: t.certificates, show: perms.has('catalog.manage') },
    { href: `${base}/payments`, label: t.payments, show: perms.has('payments.read') },
    { href: `${base}/faq`, label: t.faq, show: perms.has('cms.manage') },
    { href: `${base}/settings`, label: t.settings, show: perms.has('cms.manage') },
    { href: `${base}/media`, label: t.media, show: perms.has('cms.manage') },
    { href: `${base}/coloring`, label: t.coloring, show: perms.has('activities.manage') },
    { href: `${base}/stories`, label: t.stories, show: perms.has('activities.manage') },
    { href: `${base}/partnerships`, label: t.partnerships, show: perms.has('partnerships.manage') },
    { href: `${base}/messages`, label: t.messages, show: perms.has('support.manage') },
    { href: `${base}/support`, label: t.support, show: perms.has('support.manage') },
    { href: `${base}/reports`, label: t.reports, show: perms.has('reports.read') },
  ].filter((i) => i.show);

  return (
    <div data-surface="staff" className="min-h-dvh">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2 sm:px-6">
          <Link href={base} className="flex items-center gap-3 rounded-lg">
            <Image
              src="/brand/logo.png"
              alt={dict.common.logoAlt}
              width={792}
              height={232}
              priority
              className="h-9 w-auto"
            />
            <span className="font-semibold text-ink-muted">{dict.admin.title}</span>
          </Link>
          <div className="flex items-center gap-2">
            <Suspense fallback={<NotificationsBellFallback />}>
              <NotificationsBell lang={lang} t={dict.notifications} />
            </Suspense>
            <Suspense>
              <LanguageSwitch
                label={dict.common.switchLanguage}
                target={lang === 'ar' ? 'en' : 'ar'}
              />
            </Suspense>
            <form action={logoutAction}>
              <input type="hidden" name="lang" value={lang} />
              <Button type="submit" intent="ghost" size="sm">
                {t.logout}
              </Button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[13rem_1fr]">
        <ParentNav lang={lang} label={t.menu} items={items} />
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
