import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { FilterBar, ProgramCard } from '@/components/catalog/catalog-ui';
import { OfflineNotice } from '@/components/site/offline-notice';
import { filtersFrom, getPrograms } from '@/lib/catalog';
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
  const t = (await getDictionary(lang)).catalog.programs;
  return pageMetadata(lang, '/programs', t.title, t.intro);
}

/** Programs (requirements §4.3): cards with field, age, level; filter, search and sort. */
export default async function ProgramsPage({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const filters = filtersFrom(await searchParams);
  const [dict, programs] = await Promise.all([getDictionary(lang), getPrograms(filters, lang)]);
  const t = dict.catalog;
  const list = programs ?? [];

  return (
    <div className="pb-10">
      <SiteBanner
        title={t.programs.title}
        lead={t.programs.intro}
        image={{ src: IMAGES.smartCityLab.src, alt: IMAGES.smartCityLab.alt[lang] }}
      />
      {isPublicApiOffline ? (
        <div className="mt-10">
          <OfflineNotice
            title={dict.site.offline.title}
            body={dict.site.offline.catalog}
            href={`/${lang}/about`}
            action={dict.site.nav.about}
          />
        </div>
      ) : (
        <>
          <div className="mt-10">
            <FilterBar t={t} basePath={`/${lang}/programs`} filters={filters} />
          </div>
          <p className="mt-6 text-sm text-ink-muted" aria-live="polite">
            {t.results.replace('{n}', String(list.length))}
          </p>
          {list.length ? (
            <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((p) => (
                <li key={p.id} className="flex">
                  <ProgramCard p={p} t={t} lang={lang} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 rounded-card border-2 border-dashed border-line-strong p-8 text-center text-ink-soft">
              {t.programs.empty}
            </p>
          )}
        </>
      )}
    </div>
  );
}
