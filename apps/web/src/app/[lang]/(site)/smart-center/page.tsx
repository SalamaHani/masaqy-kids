import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, buttonVariants } from '@masaqy/ui';
import { CmsPageView, cmsMetadata } from '@/components/cms/cms-page';
import { getDictionary, isLocale } from '@/lib/i18n';

export const generateMetadata = cmsMetadata('smart-center');

const APPS = [
  'coloring',
  'shapes',
  'memory',
  'maze',
  'science',
  'robotics',
  'stories',
  'studio',
] as const;

/**
 * Smart Learning Center (requirements §5). The apps themselves are built in Steps 18–19;
 * until then each one is clearly marked "coming soon" and nothing here pretends to be playable.
 */
export default async function SmartCenterPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.site.smartCenter;

  return (
    <>
      <CmsPageView pageKey="smart-center" lang={lang} />
      <section aria-labelledby="apps-title" className="py-8">
        <h2 id="apps-title" className="text-3xl font-bold text-plum-700">
          {t.appsTitle}
        </h2>
        <p className="mt-3 max-w-[65ch] text-ink-soft">{t.appsIntro}</p>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {APPS.map((key) => (
            <li key={key} className="flex flex-col rounded-card border border-line bg-white p-5">
              <h3 className="text-lg font-semibold">{t.apps[key].title}</h3>
              <p className="mt-2 flex-1 text-sm text-ink-soft">{t.apps[key].body}</p>
              <Badge tone="sky" className="mt-4 self-start">
                {t.soon}
              </Badge>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href={`/${lang}/register`} className={buttonVariants({ size: 'lg' })}>
            {t.cta}
          </Link>
          <Link
            href={`/${lang}/kids/login`}
            className={buttonVariants({ intent: 'action', size: 'lg' })}
          >
            {t.kids}
          </Link>
        </div>
      </section>
    </>
  );
}
