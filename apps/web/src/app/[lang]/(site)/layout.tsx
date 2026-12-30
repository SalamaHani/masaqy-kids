import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { SiteFooter } from '@/components/site/site-footer';
import { SiteHeader } from '@/components/site/site-header';
import { getDictionary, isLocale } from '@/lib/i18n';

/** Public website frame: skip link, header with the main menu, content, footer. */
export default async function SiteLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-plum-600 px-4 py-2 text-white focus:not-sr-only focus:fixed focus:start-4 focus:top-4"
      >
        {t.site.skip}
      </a>
      <SiteHeader lang={lang} t={t} />
      <main id="main" tabIndex={-1} className="mx-auto max-w-6xl px-4 pb-8 outline-none sm:px-6">
        {children}
      </main>
      <SiteFooter lang={lang} t={t} />
    </>
  );
}
