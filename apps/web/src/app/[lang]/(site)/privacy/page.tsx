import { notFound } from 'next/navigation';
import { CmsPageView, cmsMetadata } from '@/components/cms/cms-page';
import { isLocale } from '@/lib/i18n';

export const generateMetadata = cmsMetadata('privacy');

export default async function Page({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  return <CmsPageView pageKey="privacy" lang={lang} />;
}
