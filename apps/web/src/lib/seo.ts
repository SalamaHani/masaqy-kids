import type { Metadata } from 'next';
import type { Locale } from './i18n';

/** Public origin of the website, used for canonical URLs, hreflang and the sitemap. */
export const SITE_URL = (process.env.SITE_URL ?? 'http://localhost:3100').replace(/\/$/, '');

/**
 * Title, description, canonical URL and the Arabic/English alternates of a page.
 * `path` is the part after the locale, e.g. "/about" ("" for home).
 */
export function pageMetadata(
  lang: Locale,
  path: string,
  title: string,
  description: string,
): Metadata {
  const url = (l: Locale) => `${SITE_URL}/${l}${path}`;
  return {
    title,
    description,
    alternates: {
      canonical: url(lang),
      languages: { ar: url('ar'), en: url('en'), 'x-default': url('ar') },
    },
    openGraph: {
      title,
      description,
      url: url(lang),
      siteName: lang === 'ar' ? 'مساقي كيدز' : 'MASAQY Kids',
      locale: lang === 'ar' ? 'ar_SA' : 'en_US',
      type: 'website',
    },
  };
}
