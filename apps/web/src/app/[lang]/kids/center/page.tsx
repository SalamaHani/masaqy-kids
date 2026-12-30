import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { FolderHeart } from 'lucide-react';
import {
  ACTIVITIES,
  ACTIVITY_CATEGORIES,
  activityBySlug,
  type ActivityCategory,
  type ActivityManifest,
  type CenterActivity,
  type SmartCenterHome,
} from '@masaqy/contracts';
import { buttonVariants, Card, cn } from '@masaqy/ui';
import { ActivityCard } from '@/components/activities/activity-card';
import { KidsNav } from '@/components/kids/kids-ui';
import { centerHref } from '@/lib/activities';
import { getDictionary, isLocale, type Locale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

/**
 * Smart Center home (requirements §5.1): an intro, categories, what the child left unfinished,
 * the most used, the new, what suits their age, and every app with a play button.
 */
export default async function SmartCenter({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ cat?: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { cat } = await searchParams;
  const dict = await getDictionary(lang);
  const t = dict.kids.center;
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const res = await asChild<SmartCenterHome>('/play/center');
  const home = res.ok ? res.data : null;
  const use = new Map<string, CenterActivity>((home?.activities ?? []).map((a) => [a.slug, a]));
  const category = ACTIVITY_CATEGORIES.find((c) => c === cat) as ActivityCategory | undefined;

  const pick = (slugs: string[]) =>
    slugs.map((s) => activityBySlug(s)).filter((a): a is ActivityManifest => !!a);
  const continuing = pick(
    (home?.activities ?? [])
      .filter((a) => a.usage.inProgress && activityBySlug(a.slug)?.live)
      .sort((x, y) => (y.usage.lastUsedAt ?? '').localeCompare(x.usage.lastUsedAt ?? ''))
      .map((a) => a.slug),
  );
  const popular = pick(home?.popular ?? []).slice(0, 3);
  const fresh = ACTIVITIES.filter((a) => use.get(a.slug)?.isNew && a.live);
  const forAge = ACTIVITIES.filter((a) => (use.get(a.slug)?.forMyAge ?? true) && a.live);
  const all = category ? ACTIVITIES.filter((a) => a.category === category) : ACTIVITIES;

  const row = (id: string, title: string, list: readonly ActivityManifest[]) =>
    list.length ? (
      <section aria-labelledby={id} className="space-y-4">
        <h2 id={id} className="font-play text-3xl font-bold text-plum-700">
          {title}
        </h2>
        <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {list.map((a) => (
            <li key={a.slug}>
              <ActivityCard
                a={a}
                use={use.get(a.slug)}
                t={t}
                lang={lang}
                index={ACTIVITIES.indexOf(a)}
              />
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  return (
    <div className="space-y-8">
      <KidsNav t={dict.kids.nav} lang={lang} current="center" />

      <Card tone="play" padding="lg" className="flex flex-wrap items-center justify-between gap-5">
        <div className="max-w-[60ch] space-y-2">
          <h1 className="font-play text-4xl font-bold text-plum-700">{t.title}</h1>
          <p className="text-lg text-ink">{t.lead}</p>
          <p className="text-ink-soft">{t.intro}</p>
        </div>
        <Link
          href={centerHref(lang, 'my-work')}
          className={buttonVariants({ size: 'lg', intent: 'outline' })}
        >
          <FolderHeart aria-hidden="true" className="size-5" />
          {t.myWork}
        </Link>
      </Card>

      {!category ? (
        <>
          {row('continue', t.continue, continuing)}
          {row('popular', t.popular, popular)}
          {row('new', t.newOnes, fresh)}
          {home?.age != null ? row('for-age', t.forAge, forAge) : null}
        </>
      ) : null}

      <section aria-labelledby="all" className="space-y-4">
        <h2 id="all" className="font-play text-3xl font-bold text-plum-700">
          {t.all}
        </h2>
        <CategoryChips lang={lang} t={t} current={category} />
        <ul className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {all.map((a) => (
            <li key={a.slug}>
              <ActivityCard
                a={a}
                use={use.get(a.slug)}
                t={t}
                lang={lang}
                index={ACTIVITIES.indexOf(a)}
              />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function CategoryChips({
  lang,
  t,
  current,
}: {
  lang: Locale;
  t: Awaited<ReturnType<typeof getDictionary>>['kids']['center'];
  current?: ActivityCategory;
}) {
  const used = ACTIVITY_CATEGORIES.filter((c) => ACTIVITIES.some((a) => a.category === c));
  const chip = (href: string, label: string, on: boolean) => (
    <li key={href}>
      <Link
        href={href}
        scroll={false}
        aria-current={on ? 'page' : undefined}
        className={cn(
          'inline-flex min-h-11 items-center rounded-full px-4 font-semibold ring-1',
          on
            ? 'bg-plum-600 text-white ring-plum-600'
            : 'bg-white text-plum-700 ring-line hover:ring-plum-300',
        )}
      >
        {label}
      </Link>
    </li>
  );
  return (
    <nav aria-label={t.all}>
      <ul className="flex flex-wrap gap-2">
        {chip(centerHref(lang), t.allCategories, !current)}
        {used.map((c) => chip(`${centerHref(lang)}?cat=${c}`, t.categories[c], current === c))}
      </ul>
    </nav>
  );
}
