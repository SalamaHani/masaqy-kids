import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonVariants } from '@masaqy/ui';
import { ages, CourseCard } from '@/components/catalog/catalog-ui';
import { bannerLinkClass, SiteBanner } from '@/components/site/site-banner';
import { OfflineNotice } from '@/components/site/offline-notice';
import { programCover } from '@/lib/imagery';
import { RichText } from '@/components/cms/sections';
import { getProgram } from '@/lib/catalog';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { pageMetadata } from '@/lib/seo';
import { isPublicApiOffline } from '@/lib/public-api-mode';

type Props = { params: Promise<{ lang: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const p = await getProgram(slug);
  return p ? pageMetadata(lang, `/programs/${slug}`, tr(p.name, lang), tr(p.summary, lang)) : {};
}

/** Program details (requirements §4.4). */
export default async function ProgramPage({ params }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const [dict, p] = await Promise.all([getDictionary(lang), getProgram(slug)]);
  if (!p) {
    if (!isPublicApiOffline) notFound();
    return (
      <div className="py-10">
        <OfflineNotice
          title={dict.site.offline.title}
          body={dict.site.offline.catalog}
          href={`/${lang}/programs`}
          action={dict.catalog.programs.back}
        />
      </div>
    );
  }
  const t = dict.catalog;
  const pt = t.programs;
  const list = (items: { ar: string; en: string }[]) =>
    items.map((x) => tr(x, lang)).filter(Boolean);
  const projects = list(p.projects);
  const modules = list(p.modules);

  return (
    <article className="pb-10">
      <SiteBanner
        title={tr(p.name, lang)}
        lead={tr(p.summary, lang)}
        before={
          <Link href={`/${lang}/programs`} className={bannerLinkClass}>
            {pt.back}
          </Link>
        }
        image={(() => {
          const src = p.imageId ? `/api/media/${p.imageId}` : programCover(p.slug);
          return src ? { src, alt: tr(p.name, lang) } : null;
        })()}
        frame="rounded"
      >
        <ul className="flex flex-wrap gap-2">
          {[
            t.fields[p.field],
            ages(t, p.ageMin, p.ageMax),
            t.levels[p.level],
            p.totalHours ? pt.hours.replace('{n}', String(p.totalHours)) : null,
          ]
            .filter(Boolean)
            .map((x) => (
              <li
                key={x}
                className="rounded-full bg-white/15 px-4 py-1.5 font-semibold ring-1 ring-white/25"
              >
                {x}
              </li>
            ))}
        </ul>
      </SiteBanner>

      {tr(p.description, lang) ? (
        <RichText
          text={tr(p.description, lang)}
          className="mt-10 max-w-[70ch] text-lg text-ink-soft"
        />
      ) : null}

      {p.pathway.length ? (
        <section aria-labelledby="pathway" className="mt-12">
          <h2 id="pathway" className="font-play text-3xl font-bold text-plum-700 sm:text-4xl">
            {pt.pathway}
          </h2>
          {/* a real sequence: the stages follow the child's age */}
          <ol className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            {p.pathway.map((s, i) => (
              <li key={i} className="rounded-[1.75rem] bg-white p-6 ring-1 ring-line">
                <p className="text-sm font-semibold text-blue-600">
                  {s.ageMin && s.ageMax ? ages(t, s.ageMin, s.ageMax) : `${i + 1}`}
                </p>
                <h3 className="mt-1 text-xl font-bold">{tr(s.title, lang)}</h3>
                {tr(s.body, lang) ? <p className="mt-2 text-ink-soft">{tr(s.body, lang)}</p> : null}
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <div className="mt-12 grid gap-10 md:grid-cols-2">
        {projects.length ? (
          <section aria-labelledby="projects">
            <h2 id="projects" className="font-play text-2xl font-bold text-plum-700">
              {pt.projects}
            </h2>
            <ul className="mt-4 list-disc space-y-2 ps-6 text-ink-soft">
              {projects.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </section>
        ) : null}
        {modules.length ? (
          <section aria-labelledby="modules">
            <h2 id="modules" className="font-play text-2xl font-bold text-plum-700">
              {pt.modules}
            </h2>
            <ol className="mt-4 list-decimal space-y-2 ps-6 text-ink-soft">
              {modules.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ol>
          </section>
        ) : null}
        {p.tools.length ? (
          <section aria-labelledby="tools">
            <h2 id="tools" className="font-play text-2xl font-bold text-plum-700">
              {pt.tools}
            </h2>
            <ul className="mt-4 flex flex-wrap gap-2" dir="ltr">
              {p.tools.map((tool) => (
                <li
                  key={tool}
                  className="rounded-full bg-paper px-3 py-1 text-sm font-medium ring-1 ring-line"
                >
                  {tool}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {tr(p.method, lang) ? (
          <section aria-labelledby="method">
            <h2 id="method" className="font-play text-2xl font-bold text-plum-700">
              {pt.method}
            </h2>
            <RichText text={tr(p.method, lang)} className="mt-4 text-ink-soft" />
          </section>
        ) : null}
        {tr(p.requirements, lang) ? (
          <section aria-labelledby="requirements">
            <h2 id="requirements" className="font-play text-2xl font-bold text-plum-700">
              {pt.requirements}
            </h2>
            <RichText text={tr(p.requirements, lang)} className="mt-4 text-ink-soft" />
          </section>
        ) : null}
      </div>

      <section aria-labelledby="courses" className="mt-14">
        <h2 id="courses" className="font-play text-3xl font-bold text-plum-700 sm:text-4xl">
          {pt.courses}
        </h2>
        {p.courses?.length ? (
          <ul className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {p.courses.map((c) => (
              <li key={c.id} className="flex">
                <CourseCard c={c} t={t} lang={lang} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-6 rounded-card bg-plum-50 p-6">
            <p className="max-w-[60ch] text-plum-700">{pt.noCourses}</p>
            <Link href={`/${lang}/contact#form`} className={buttonVariants({ className: 'mt-4' })}>
              {pt.inquire}
            </Link>
          </div>
        )}
      </section>
    </article>
  );
}
