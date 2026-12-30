import type { Metadata } from 'next';
import { Cairo, DM_Sans, Outfit } from 'next/font/google';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { dirOf, getDictionary, isLocale, locales } from '@/lib/i18n';
import '../globals.css';

/**
 * Same type as the INVEX website: DM Sans for copy and Outfit for headings in Latin, with Cairo
 * for Arabic (and first on Arabic pages). The stacks are assembled per language in tokens.css.
 */
const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-dm-sans', display: 'swap' });
const outfit = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap' });
const cairo = Cairo({ subsets: ['arabic', 'latin'], variable: '--font-cairo', display: 'swap' });

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = await getDictionary(lang);
  return {
    title: {
      default: `${t.meta.siteName} | ${t.meta.tagline}`,
      template: `%s | ${t.meta.siteName}`,
    },
    icons: { icon: '/brand/mark.png' },
  };
}

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();

  return (
    <html
      lang={lang}
      dir={dirOf(lang)}
      className={`${cairo.variable} ${dmSans.variable} ${outfit.variable}`}
    >
      <body data-surface="site">{children}</body>
    </html>
  );
}
