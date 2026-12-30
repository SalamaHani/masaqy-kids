import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonVariants } from '@masaqy/ui';
import { ArrowLeft } from 'lucide-react';
import { ProgramCard } from '@/components/catalog/catalog-ui';
import { SectionTitle } from '@/components/site/decor';
import { ProgramCarousel } from '@/components/site/program-carousel';
import { SchoolsMarquee } from '@/components/site/schools-marquee';
import { cmsMetadata } from '@/components/cms/cms-page';
import { CmsSections } from '@/components/cms/sections';
import { getPrograms } from '@/lib/catalog';
import { getCmsPage, getSettings, tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { SITE_URL } from '@/lib/seo';

export const generateMetadata = cmsMetadata('home');

/**
 * Home page (requirements §4.1). All sections come from the admin.
 * Featured programs join in Step 9 and children's projects in Step 15, when that data exists.
 */
export default async function HomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [page, settings, dict, programs] = await Promise.all([
    getCmsPage('home'),
    getSettings(),
    getDictionary(lang),
    getPrograms({ sort: 'featured' }, lang),
  ]);
  if (!page) notFound();
  const featured = (programs ?? []).filter((p) => p.featured).slice(0, 9);
  const t = dict.catalog;

  // home §6 "featured programs": after the age groups, live from the catalog
  const featuredSection = featured.length ? (
    <section className="py-16" aria-labelledby="featured-programs">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionTitle
          title={<span id="featured-programs">{t.programs.featured}</span>}
          lead={t.programs.intro}
        />
        <Link
          href={`/${lang}/programs`}
          className={buttonVariants({ intent: 'outline', className: 'group gap-2' })}
        >
          {t.programs.allPrograms}
          <ArrowLeft
            aria-hidden="true"
            className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180 ltr:group-hover:translate-x-1"
          />
        </Link>
      </div>
      <ProgramCarousel
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        prevLabel={dict.site.home.prev}
        nextLabel={dict.site.home.next}
      >
        {featured.map((p) => (
          <ProgramCard key={p.id} p={p} t={t} lang={lang} />
        ))}
      </ProgramCarousel>
    </section>
  ) : null;

  const allPrograms = programs ?? [];
  const live = (
    <>
      {featuredSection}
      {allPrograms.length ? (
        <SchoolsMarquee
          programs={allPrograms}
          lang={lang}
          title={t.programs.schoolsTitle}
          lead={t.programs.schoolsLead.replace('{n}', String(allPrograms.length))}
        />
      ) : null}
    </>
  );

  // structured data for search engines: who we are and how to reach us
  const sameAs = settings ? Object.values(settings.socials).filter(Boolean) : [];
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'EducationalOrganization',
    name: lang === 'ar' ? 'مساقي كيدز' : 'MASAQY Kids',
    alternateName: lang === 'ar' ? 'MASAQY Kids' : 'مساقي كيدز',
    url: `${SITE_URL}/${lang}`,
    logo: `${SITE_URL}/brand/logo.png`,
    description: tr(page.description, lang),
    ...(settings?.email ? { email: settings.email } : {}),
    ...(settings?.phone ? { telephone: settings.phone } : {}),
    ...(sameAs.length ? { sameAs } : {}),
  };

  return (
    <>
      <script
        type="application/ld+json"
        // JSON.stringify output with "<" escaped cannot close the script tag
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />
      <CmsSections
        page={page}
        lang={lang}
        after={{ 'age-groups': live }}
        badge={dict.site.heroBadge}
        slider={dict.site.slider}
      />
    </>
  );
}
