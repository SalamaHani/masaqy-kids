import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Lock } from 'lucide-react';
import type { StorySummary } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { Stars } from '@/components/activities/games/game-kit';
import { SceneView } from '@/components/activities/scene';
import { KidsNav } from '@/components/kids/kids-ui';
import { centerHref } from '@/lib/activities';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

/** Smart Stories (§5.8): the library. */
export default async function Stories({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const dict = await getDictionary(lang);
  const t = dict.kids.stories;
  const res = await asChild<StorySummary[]>('/play/stories');
  const stories = res.ok ? res.data : [];

  return (
    <div className="space-y-6">
      <KidsNav t={dict.kids.nav} lang={lang} current="center" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-play text-4xl font-bold text-plum-700">{t.title}</h1>
          <p className="text-lg text-ink-soft">{t.lead}</p>
        </div>
        <Link href={centerHref(lang)} className="font-semibold text-blue-600 hover:underline">
          {dict.kids.games.back}
        </Link>
      </div>
      {stories.length ? (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {stories.map((s) => {
            const body = (
              <>
                <SceneView scene={s.cover} className="aspect-[8/5] w-full" />
                <div className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="blue">
                      {dict.kids.center.ages
                        .replace('{min}', String(s.ageMin))
                        .replace('{max}', String(s.ageMax))}
                    </Badge>
                    <span className="text-sm text-ink-muted">
                      {t.pages.replace('{n}', String(s.pages))}
                    </span>
                    {s.locked ? (
                      <Badge tone="warning">
                        <Lock aria-hidden="true" className="me-1 inline size-3.5" />
                        {t.locked}
                      </Badge>
                    ) : null}
                  </div>
                  <h2 className="font-play text-2xl font-bold text-ink">{s.title[lang]}</h2>
                  <p className="text-ink-soft">{s.locked ? t.lockedHint : s.summary[lang]}</p>
                  {s.result ? (
                    <p className="flex items-center gap-2 text-sm font-semibold text-success">
                      <Stars n={s.result.stars} size="sm" />
                      {t.finished}
                    </p>
                  ) : null}
                </div>
              </>
            );
            return (
              <li key={s.id}>
                {s.locked ? (
                  <div className="overflow-hidden rounded-3xl bg-white opacity-75 ring-1 ring-line">
                    {body}
                  </div>
                ) : (
                  <Link
                    href={centerHref(lang, `stories/${s.id}`)}
                    className="block overflow-hidden rounded-3xl bg-white ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lg"
                  >
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-3xl bg-white p-6 text-lg ring-1 ring-line">{t.empty}</p>
      )}
    </div>
  );
}
