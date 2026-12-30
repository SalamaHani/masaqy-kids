import Image from 'next/image';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { Button } from '@masaqy/ui';
import { LanguageSwitch } from '@/components/language-switch';
import { NotificationsBell, NotificationsBellFallback } from '@/components/notifications-bell';
import { getDictionary, isLocale } from '@/lib/i18n';
import { currentUser } from '@/lib/session';
import { logoutAction } from '../(auth)/actions';
import { ParentNav } from './parent-nav';

export const metadata = { robots: { index: false, follow: false } };

/** Parent dashboard frame. Only items that work today are in the menu; more arrive with each step. */
export default async function ParentLayout({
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
  if (!me) redirect(`/${lang}/login?next=/${lang}/parent`);
  if (!me.roles.includes('PARENT')) redirect(`/${lang}/account`);
  const t = dict.parent.nav;

  return (
    <div data-surface="parent" className="min-h-dvh">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href={`/${lang}/parent`} className="rounded-lg">
            <Image
              src="/brand/logo.png"
              alt={dict.common.logoAlt}
              width={792}
              height={232}
              priority
              className="h-10 w-auto"
            />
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
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[14rem_1fr]">
        <ParentNav
          lang={lang}
          label={t.menu}
          items={[
            { href: `/${lang}/parent`, label: t.home, exact: true },
            { href: `/${lang}/parent/children`, label: t.children },
            { href: `/${lang}/parent/orders`, label: t.orders },
            { href: `/${lang}/parent/support`, label: t.support },
            { href: `/${lang}/account`, label: t.account },
          ]}
        />
        <main className="min-w-0">{children}</main>
      </div>
    </div>
  );
}
