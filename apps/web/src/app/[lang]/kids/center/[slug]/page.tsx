import Link from 'next/link';
import { notFound } from 'next/navigation';
import { activityBySlug } from '@masaqy/contracts';
import { buttonVariants, Card } from '@masaqy/ui';
import { ActivityIcon } from '@/components/activities/activity-icon';
import { KidsNav } from '@/components/kids/kids-ui';
import { centerHref, playerHref } from '@/lib/activities';
import { getDictionary, isLocale } from '@/lib/i18n';

/** An activity's details (§5.10): what it is, for which ages, the skill, difficulty, time, how to play. */
export default async function ActivityDetails({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}) {
  const { lang, slug } = await params;
  if (!isLocale(lang)) notFound();
  const a = activityBySlug(slug);
  if (!a) notFound();
  const dict = await getDictionary(lang);
  const t = dict.kids.center;
  const play = playerHref(a, lang);
  const facts = [
    [t.detail.age, t.ages.replace('{min}', String(a.ageMin)).replace('{max}', String(a.ageMax))],
    [t.detail.skills, a.skills.map((s) => t.skills[s]).join(lang === 'ar' ? '، ' : ', ')],
    [t.detail.difficulty, t.difficulty[a.difficulty]],
    [t.detail.time, t.minutes.replace('{n}', String(a.minutes))],
  ] as const;

  return (
    <div className="space-y-6">
      <KidsNav t={dict.kids.nav} lang={lang} current="center" />
      <Link
        href={centerHref(lang)}
        className="inline-block font-semibold text-blue-600 hover:underline"
      >
        {t.detail.back}
      </Link>
      <Card tone="play" padding="lg" className="space-y-6">
        <div className="flex flex-wrap items-center gap-5">
          <div className="grid size-24 place-items-center rounded-3xl bg-white text-plum-600 shadow-md">
            <ActivityIcon name={a.icon} className="size-14" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            <p className="font-semibold text-ink-muted">{t.categories[a.category]}</p>
            <h1 className="font-play text-4xl font-bold text-plum-700">{a.name[lang]}</h1>
            <p className="max-w-[60ch] text-lg text-ink-soft">{a.summary[lang]}</p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {facts.map(([k, v]) => (
            <div
              key={k}
              className="flex flex-col-reverse rounded-2xl bg-white p-4 ring-1 ring-line"
            >
              <dt className="text-sm text-ink-muted">{k}</dt>
              <dd className="font-play text-lg font-bold text-ink">{v}</dd>
            </div>
          ))}
        </dl>
        {a.howTo[lang].length ? (
          <section aria-labelledby="how" className="space-y-3">
            <h2 id="how" className="font-play text-2xl font-bold text-plum-700">
              {t.detail.how}
            </h2>
            <ol className="list-decimal space-y-2 ps-6 text-lg text-ink-soft">
              {a.howTo[lang].map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </section>
        ) : null}
        {play ? (
          <Link href={play} className={buttonVariants({ size: 'lg' })}>
            {t.detail.start}
          </Link>
        ) : (
          <p className="rounded-2xl bg-white p-4 text-lg font-semibold text-plum-700 ring-1 ring-line">
            {t.detail.soon}
          </p>
        )}
      </Card>
    </div>
  );
}
