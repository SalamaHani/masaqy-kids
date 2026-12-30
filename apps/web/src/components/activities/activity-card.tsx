import Link from 'next/link';
import type { ActivityManifest, CenterActivity } from '@masaqy/contracts';
import { Badge, buttonVariants, cn } from '@masaqy/ui';
import { centerHref, playerHref } from '@/lib/activities';
import type { Dictionary, Locale } from '@/lib/i18n';
import { ActivityIcon } from './activity-icon';

const TONES = [
  'from-plum-100 to-lilac-50 text-plum-700',
  'from-sky-200 to-white text-blue-600',
  'from-sun-300/60 to-white text-sun-700',
  'from-lilac-100 to-white text-violet-800',
] as const;

/** One app in the Smart Center: icon, name, age, time, and a big play button (§5.1). */
export function ActivityCard({
  a,
  use,
  t,
  lang,
  index,
}: {
  a: ActivityManifest;
  use?: CenterActivity;
  t: Dictionary['kids']['center'];
  lang: Locale;
  index: number;
}) {
  const play = playerHref(a, lang);
  return (
    <article className="flex h-full flex-col gap-4 rounded-[1.75rem] bg-white p-5 ring-1 ring-line transition-shadow hover:shadow-lg">
      <div className="flex items-start gap-4">
        <div
          className={cn(
            'grid size-16 shrink-0 place-items-center rounded-2xl bg-gradient-to-br',
            TONES[index % TONES.length],
          )}
        >
          <ActivityIcon name={a.icon} className="size-9" />
        </div>
        <div className="min-w-0 space-y-1">
          <h3 className="font-play text-xl font-bold text-ink">{a.name[lang]}</h3>
          <div className="flex flex-wrap gap-1.5">
            {!a.live ? (
              <Badge tone="neutral">{t.comingSoon}</Badge>
            ) : use?.isNew ? (
              <Badge tone="sun">{t.new}</Badge>
            ) : null}
            <Badge tone="sky">
              {t.ages.replace('{min}', String(a.ageMin)).replace('{max}', String(a.ageMax))}
            </Badge>
            <Badge tone="plum">{t.minutes.replace('{n}', String(a.minutes))}</Badge>
          </div>
        </div>
      </div>
      <p className="text-ink-soft">{a.summary[lang]}</p>
      {use?.usage.sessions ? (
        <p className="text-sm text-ink-muted">
          {t.usedTimes.replace('{n}', String(use.usage.sessions))}
        </p>
      ) : null}
      <div className="mt-auto flex flex-wrap gap-2">
        {play ? (
          <Link href={play} className={buttonVariants({ size: 'lg' })}>
            {t.play}
          </Link>
        ) : null}
        <Link
          href={centerHref(lang, a.slug)}
          className={buttonVariants({ size: 'lg', intent: 'outline' })}
        >
          {t.details}
        </Link>
      </div>
    </article>
  );
}
