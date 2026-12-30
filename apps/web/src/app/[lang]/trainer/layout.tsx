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

/** The trainer's space: their groups, their week, attendance and reviews (staff surface). */
export default async function TrainerLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const me = await currentUser();
  if (!me) redirect(`/${lang}/login?next=/${lang}/trainer`);
  // admins hold every permission, so they can open a group's attendance and report from here too
  if (!(await myPermissions()).includes('cohorts.teach')) redirect(`/${lang}/account`);
  const dict = await getDictionary(lang);
  const t = dict.trainer;
  const base = `/${lang}/trainer`;
  const items = [
    { href: base, label: t.nav.home, exact: true },
    { href: `${base}/schedule`, label: t.nav.schedule },
    ...(me.roles.includes('ADMIN') ? [{ href: `/${lang}/admin`, label: dict.admin.title }] : []),
  ];

  return (
    <div data-surface="staff" className="min-h-dvh">
      <header className="border-b border-line bg-white print:hidden">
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
            <span className="font-semibold text-ink-muted">{t.title}</span>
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
                {t.nav.logout}
              </Button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[13rem_1fr] print:block">
        <div className="print:hidden">
          <ParentNav lang={lang} label={t.menu} items={items} />
        </div>
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
