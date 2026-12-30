import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import type { PageKey } from '@masaqy/contracts';
import { getCmsPage, tr } from '@/lib/cms';
import { isLocale, type Locale } from '@/lib/i18n';
import { pageMetadata } from '@/lib/seo';
import { CmsSections } from './sections';

const PATHS: Record<PageKey, string> = {
  home: '',
  about: '/about',
  schools: '/schools',
  'smart-center': '/smart-center',
  contact: '/contact',
  privacy: '/privacy',
  terms: '/terms',
};

/** generateMetadata for a CMS page: title and description come from the admin. */
export function cmsMetadata(key: PageKey) {
  return async ({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> => {
    const { lang } = await params;
    if (!isLocale(lang)) return {};
    const page = await getCmsPage(key);
    if (!page) return {};
    const meta = pageMetadata(lang, PATHS[key], tr(page.title, lang), tr(page.description, lang));
    // the home title is the full brand title, not "x | MASAQY Kids"
    return key === 'home' ? { ...meta, title: { absolute: tr(page.title, lang) } } : meta;
  };
}

/** A page made only of CMS sections. Unpublished pages are 404 for visitors. */
export async function CmsPageView({ pageKey, lang }: { pageKey: PageKey; lang: Locale }) {
  const page = await getCmsPage(pageKey);
  if (!page) notFound();
  return <CmsSections page={page} lang={lang} />;
}
