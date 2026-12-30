import type { MetadataRoute } from 'next';
import { PAGE_KEYS, type PageKey } from '@masaqy/contracts';
import { getOfflineCmsPage } from '@/lib/offline-pages';
import { isPublicApiOffline } from '@/lib/public-api-mode';
import { SITE_URL } from '@/lib/seo';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';

/** Only published pages are listed; each one with its Arabic and English address. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths: Record<PageKey, string> = {
    home: '',
    about: '/about',
    schools: '/schools',
    'smart-center': '/smart-center',
    contact: '/contact',
    privacy: '/privacy',
    terms: '/terms',
  };
  const published = isPublicApiOffline
    ? PAGE_KEYS.filter((key) => getOfflineCmsPage(key) !== null)
    : await Promise.all(
        PAGE_KEYS.map(async (key) => {
          const res = await fetch(`${GATEWAY_URL}/api/v1/cms/pages/${key}`, {
            next: { revalidate: 3600, tags: ['cms'] },
          }).catch(() => null);
          return res?.ok ? key : null;
        }),
      );
  // every published program and course has its own page
  const catalog = async (kind: 'programs' | 'courses') => {
    const res = await fetch(`${GATEWAY_URL}/api/v1/catalog/${kind}`, {
      next: { revalidate: 3600, tags: ['catalog'] },
    }).catch(() => null);
    const rows = res?.ok ? ((await res.json()) as { slug: string }[]) : [];
    return rows.map((r) => `/${kind}/${r.slug}`);
  };
  const [programs, courses] = isPublicApiOffline
    ? [[], []]
    : await Promise.all([catalog('programs'), catalog('courses')]);
  const entries = [
    ...published.filter((k): k is PageKey => k !== null).map((k) => paths[k]),
    '/faq',
    '/projects',
    '/verify',
    '/programs',
    '/courses',
    ...programs,
    ...courses,
  ];
  return entries.map((path) => ({
    url: `${SITE_URL}/ar${path}`,
    changeFrequency: 'weekly',
    priority: path === '' ? 1 : 0.7,
    alternates: { languages: { ar: `${SITE_URL}/ar${path}`, en: `${SITE_URL}/en${path}` } },
  }));
}
