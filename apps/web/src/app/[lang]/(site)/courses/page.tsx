import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CourseCard, FilterBar } from '@/components/catalog/catalog-ui';
import { OfflineNotice } from '@/components/site/offline-notice';
import { filtersFrom, getCourses } from '@/lib/catalog';
import { getDictionary, isLocale } from '@/lib/i18n';
import { IMAGES } from '@/lib/imagery';
import { pageMetadata } from '@/lib/seo';
import { isPublicApiOffline } from '@/lib/public-api-mode';
import { SiteBanner } from '@/components/site/site-banner';

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = (await getDictionary(lang)).catalog.courses;
  return pageMetadata(lang, '/courses', t.title, t.intro);
}

/**
 * Courses (requirements §4.5). Filters: field, age, format, search, sort.
 * Start dates, seats and "available / upcoming / closed" come with cohorts in Step 10.
 */
export default async function CoursesPage({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const filters = filtersFrom(await searchParams);
  const [dict, courses] = await Promise.all([getDictionary(lang), getCourses(filters, lang)]);
  const t = dict.catalog;
  const list = courses ?? [];

  return (
    <div className="pb-10">
      <SiteBanner
        title={t.courses.title}
        lead={t.courses.intro}
        image={{ src: IMAGES.smartHome.src, alt: IMAGES.smartHome.alt[lang] }}
      />
      {isPublicApiOffline ? (
        <div className="mt-10">
          <OfflineNotice
            title={dict.site.offline.title}
            body={dict.site.offline.catalog}
            href={`/${lang}/programs`}
            action={dict.site.offline.backPrograms}
          />
        </div>
      ) : (
        <>
          <div className="mt-10">
            <FilterBar t={t} basePath={`/${lang}/courses`} filters={filters} withMode />
          </div>
          <p className="mt-6 text-sm text-ink-muted" aria-live="polite">
            {t.results.replace('{n}', String(list.length))}
          </p>
          {list.length ? (
            <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((c) => (
                <li key={c.id} className="flex">
                  <CourseCard c={c} t={t} lang={lang} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 rounded-card border-2 border-dashed border-line-strong p-8 text-center text-ink-soft">
              {t.courses.empty}
            </p>
          )}
        </>
      )}
    </div>
  );
}
