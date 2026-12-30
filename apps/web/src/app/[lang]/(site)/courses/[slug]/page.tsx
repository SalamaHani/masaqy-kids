import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatSar } from '@masaqy/contracts';
import { buttonVariants } from '@masaqy/ui';
import { ages, AvailabilityBadge } from '@/components/catalog/catalog-ui';
import { bannerLinkClass, SiteBanner } from '@/components/site/site-banner';
import { OfflineNotice } from '@/components/site/offline-notice';
import { programCover } from '@/lib/imagery';
import { RichText } from '@/components/cms/sections';
import { getCourse } from '@/lib/catalog';
import { formatClock, formatDate, formatDateTime } from '@/lib/datetime';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { pageMetadata } from '@/lib/seo';
import { isPublicApiOffline } from '@/lib/public-api-mode';

type Props = { params: Promise<{ lang: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, slug } = await params;
  if (!isLocale(lang)) return {};
  const c = await getCourse(slug);
  return c ? pageMetadata(lang, `/courses/${slug}`, tr(c.name, lang), tr(c.summary, lang)) : {};
}

/**
 * Course details (requirements §4.6) with its upcoming groups: dates, days, trainer, seats.
 * The register button arrives with payments (Step 16); until then the page says so plainly.
 */
export default async function CoursePage({ params }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const [dict, c] = await Promise.all([getDictionary(lang), getCourse(slug)]);
  if (!c) {
    if (!isPublicApiOffline) notFound();
    return (
      <div className="py-10">
        <OfflineNotice
          title={dict.site.offline.title}
          body={dict.site.offline.catalog}
          href={`/${lang}/courses`}
          action={dict.catalog.courses.back}
        />
      </div>
    );
  }
  const t = dict.catalog;
  const ct = t.courses;
  const list = (items: { ar: string; en: string }[]) =>
    items.map((x) => tr(x, lang)).filter(Boolean);

  const cohorts = c.cohorts ?? [];
  const h = t.cohorts;
  const days = (d: number[]) => d.map((n) => dict.weekdays[n]).join(lang === 'ar' ? ' و' : ', ');

  const facts = [
    ages(t, c.ageMin, c.ageMax),
    t.levels[c.level],
    t.modes[c.deliveryMode],
    ct.sessions.replace('{n}', String(c.sessionsCount)),
    ct.minutes.replace('{n}', String(c.sessionMinutes)),
    ct.weeks.replace('{n}', String(c.durationWeeks)),
  ];

  return (
    <article className="pb-10">
      <SiteBanner
        title={tr(c.name, lang)}
        lead={tr(c.summary, lang)}
        before={
          <div className="flex flex-wrap gap-2">
            <Link href={`/${lang}/courses`} className={bannerLinkClass}>
              {ct.back}
            </Link>
            <Link href={`/${lang}/programs/${c.program.slug}`} className={bannerLinkClass}>
              {tr(c.program.name, lang)}
            </Link>
          </div>
        }
        image={(() => {
          const src = c.imageId ? `/api/media/${c.imageId}` : programCover(c.program.slug);
          return src ? { src, alt: tr(c.name, lang) } : null;
        })()}
        frame="rounded"
      >
        <ul className="flex flex-wrap gap-2">
          {[ages(t, c.ageMin, c.ageMax), t.levels[c.level], t.modes[c.deliveryMode]].map((x) => (
            <li
              key={x}
              className="rounded-full bg-white/15 px-4 py-1.5 font-semibold ring-1 ring-white/25"
            >
              {x}
            </li>
          ))}
        </ul>
      </SiteBanner>
      <div className="mt-10 grid gap-10 lg:grid-cols-[1.6fr_1fr]">
        <div>
          {tr(c.description, lang) ? (
            <RichText
              text={tr(c.description, lang)}
              className="mt-8 max-w-[70ch] text-lg text-ink-soft"
            />
          ) : null}

          <section aria-labelledby="cohorts" className="mt-10">
            <h2 id="cohorts" className="font-play text-2xl font-bold text-plum-700 sm:text-3xl">
              {h.title}
            </h2>
            {cohorts.length ? (
              <ul className="mt-4 space-y-4">
                {cohorts.map((g) => (
                  <li key={g.id} className="rounded-[1.75rem] bg-white p-6 ring-1 ring-line">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <p className="text-lg font-bold">{formatDate(g.startsAt, lang)}</p>
                      <AvailabilityBadge t={t} value={g.availability} />
                    </div>
                    <dl className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-ink-muted">{h.days}</dt>
                        <dd>
                          {days(g.weekdays)}{' '}
                          {h.at.replace('{time}', formatClock(g.startTime, lang))}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-ink-muted">{h.ends}</dt>
                        <dd>
                          {formatDate(g.endsAt, lang)} ·{' '}
                          {h.sessions.replace('{n}', String(g.sessionsCount))}
                        </dd>
                      </div>
                      {g.trainerName ? (
                        <div>
                          <dt className="text-ink-muted">{h.trainer}</dt>
                          <dd>{g.trainerName}</dd>
                        </div>
                      ) : null}
                      {tr(g.location, lang) ? (
                        <div>
                          <dt className="text-ink-muted">{h.location}</dt>
                          <dd>{tr(g.location, lang)}</dd>
                        </div>
                      ) : null}
                    </dl>
                    <p className="mt-3 text-sm font-medium text-plum-700">
                      {h.seatsLeft
                        .replace('{n}', String(g.seatsLeft))
                        .replace('{total}', String(g.capacity))}
                    </p>
                    {g.availability === 'upcoming' && g.enrollmentOpensAt ? (
                      <p className="mt-1 text-sm text-ink-soft">
                        {h.opensAt.replace('{date}', formatDateTime(g.enrollmentOpensAt, lang))}
                      </p>
                    ) : null}
                    {g.availability === 'open' && g.enrollmentClosesAt ? (
                      <p className="mt-1 text-sm text-ink-soft">
                        {h.closesAt.replace('{date}', formatDateTime(g.enrollmentClosesAt, lang))}
                      </p>
                    ) : null}
                    {g.availability === 'open' ? (
                      <Link
                        href={`/${lang}/parent/enroll/${g.id}`}
                        className={buttonVariants({ size: 'md', className: 'mt-4' })}
                      >
                        {h.register}
                      </Link>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-4 text-ink-soft">{h.noneYet}</p>
            )}
          </section>

          {list(c.objectives).length ? (
            <section aria-labelledby="objectives" className="mt-10">
              <h2
                id="objectives"
                className="font-play text-2xl font-bold text-plum-700 sm:text-3xl"
              >
                {ct.objectives}
              </h2>
              <ul className="mt-4 list-disc space-y-2 ps-6 text-ink-soft">
                {list(c.objectives).map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </section>
          ) : null}
          {list(c.skills).length ? (
            <section aria-labelledby="skills" className="mt-10">
              <h2 id="skills" className="font-play text-2xl font-bold text-plum-700 sm:text-3xl">
                {ct.skills}
              </h2>
              <ul className="mt-4 flex flex-wrap gap-2">
                {list(c.skills).map((x) => (
                  <li
                    key={x}
                    className="rounded-full bg-plum-50 px-3 py-1 font-medium text-plum-700"
                  >
                    {x}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {tr(c.prerequisites, lang) ? (
            <section aria-labelledby="prereq" className="mt-10">
              <h2 id="prereq" className="font-play text-2xl font-bold text-plum-700 sm:text-3xl">
                {ct.prerequisites}
              </h2>
              <RichText text={tr(c.prerequisites, lang)} className="mt-4 text-ink-soft" />
            </section>
          ) : null}
          {tr(c.cancellationPolicy, lang) ? (
            <section aria-labelledby="cancel" className="mt-10">
              <h2 id="cancel" className="font-play text-2xl font-bold text-plum-700 sm:text-3xl">
                {ct.cancellation}
              </h2>
              <RichText text={tr(c.cancellationPolicy, lang)} className="mt-4 text-ink-soft" />
            </section>
          ) : null}
        </div>

        <aside
          aria-labelledby="facts"
          className="h-fit space-y-6 rounded-[2rem] bg-white p-7 shadow-xl shadow-plum-900/5 ring-1 ring-line lg:sticky lg:top-24"
        >
          <div>
            <p className="text-sm text-ink-muted">{ct.price}</p>
            <p className="text-3xl font-bold text-plum-700">
              {c.priceHalalas ? formatSar(c.priceHalalas, lang) : ct.free}
            </p>
          </div>
          <div>
            <h2 id="facts" className="mb-3 font-semibold">
              {ct.facts}
            </h2>
            <ul className="space-y-2 text-ink-soft">
              {facts.map((value) => (
                <li key={value}>{value}</li>
              ))}
            </ul>
          </div>
          <div className="border-t border-line pt-5">
            <h2 className="font-semibold">{ct.schedule}</h2>
            <div className="mt-2">
              <AvailabilityBadge t={t} value={c.availability} />
            </div>
            <p className="mt-3 text-sm text-ink-soft">
              {cohorts.some((g) => g.availability === 'open')
                ? h.registerHint
                : cohorts.length
                  ? h.registerSoon
                  : ct.scheduleSoon}
            </p>
            <Link
              href={`/${lang}/contact#form`}
              className={buttonVariants({ intent: 'outline', size: 'sm', className: 'mt-4' })}
            >
              {ct.inquire}
            </Link>
          </div>
        </aside>
      </div>
    </article>
  );
}
