import 'server-only';
import type { CmsPage, FaqItem, Localized, PageKey, SiteSettings } from '@masaqy/contracts';
import type { Locale } from './i18n';
import { getOfflineCmsPage } from './offline-pages';
import { isPublicApiOffline } from './public-api-mode';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';

/** Cache tag for all public website content; admin saves call revalidateTag(CMS_TAG). */
export const CMS_TAG = 'cms';

async function publicGet<T>(path: string): Promise<T | null> {
  if (isPublicApiOffline) return null;
  try {
    const res = await fetch(`${GATEWAY_URL}/api/v1${path}`, {
      // cached for a minute and refreshed immediately when an admin saves
      next: { revalidate: 60, tags: [CMS_TAG] },
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export const getCmsPage = (key: PageKey) =>
  isPublicApiOffline
    ? Promise.resolve(getOfflineCmsPage(key))
    : publicGet<CmsPage>(`/cms/pages/${key}`);
export const getFaq = () => publicGet<FaqItem[]>('/cms/faq');
export const getSettings = () => publicGet<SiteSettings>('/cms/settings');

/** English falls back to Arabic when the admin left it empty (Arabic-first content). */
export function tr(value: Localized | undefined, lang: Locale): string {
  if (!value) return '';
  return lang === 'en' ? value.en || value.ar : value.ar;
}

/** Internal CMS links get the locale prefix; https links stay as they are. */
export function cmsHref(href: string, lang: Locale): { href: string; external: boolean } {
  if (href.startsWith('https://')) return { href, external: true };
  return { href: `/${lang}${href === '/' ? '' : href}`, external: false };
}
