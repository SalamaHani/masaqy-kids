import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Lock } from 'lucide-react';
import type { ColoringCategoryView, ColoringTemplateView } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { ArtPreview } from '@/components/activities/art';
import { KidsNav } from '@/components/kids/kids-ui';
import { centerHref } from '@/lib/activities';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

/** Smart Coloring, screen 2 (§5.2): the drawings of one category. Members-only ones show a lock. */
export default async function ColoringTemplates({
  params,
}: {
  params: Promise<{ lang: string; category: string }>;
}) {
  const { lang, category } = await params;
  if (!isLocale(lang) || !/^[a-z0-9-]{2,40}$/.test(category)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.kids.coloring;
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const res = await asChild<{ category: ColoringCategoryView; templates: ColoringTemplateView[] }>(
    `/play/coloring/categories/${category}`,
  );
  if (!res.ok) notFound();
  const { category: cat, templates } = res.data;

  return (
    <div className="space-y-6">
      <KidsNav t={dict.kids.nav} lang={lang} current="center" />
      <Link
        href={centerHref(lang, 'coloring')}
        className="inline-block font-semibold text-blue-600 hover:underline"
      >
        {t.back}
      </Link>
      <div>
        <h1 className="font-play text-4xl font-bold text-plum-700">{cat.name[lang]}</h1>
        <p className="mt-2 text-lg text-ink-soft">{t.pickDrawing}</p>
      </div>
      {templates.length ? (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
          {templates.map((tpl) => {
            const body = (
              <>
                <ArtPreview art={tpl.art} className="aspect-square w-full rounded-2xl bg-white" />
                <span className="flex items-center justify-between gap-2">
                  <span className="font-play text-lg font-bold">{tpl.title[lang]}</span>
                  {tpl.locked ? (
                    <Badge tone="neutral">
                      <Lock aria-hidden="true" className="size-3.5" />
                      {t.locked}
                    </Badge>
                  ) : null}
                </span>
                <span className="text-sm text-ink-muted">
                  {dict.kids.center.ages
                    .replace('{min}', String(tpl.ageMin))
                    .replace('{max}', String(tpl.ageMax))}
                </span>
              </>
            );
            return (
              <li key={tpl.id}>
                {tpl.locked ? (
                  <div
                    className="flex h-full flex-col gap-2 rounded-[1.75rem] bg-white/70 p-3 opacity-70 ring-1 ring-line"
                    title={t.lockedHint}
                  >
                    {body}
                    <span className="text-xs text-ink-muted">{t.lockedHint}</span>
                  </div>
                ) : (
                  <Link
                    href={centerHref(lang, `coloring/draw/${tpl.id}`)}
                    className="flex h-full flex-col gap-2 rounded-[1.75rem] bg-white p-3 ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-plum-200"
                  >
                    {body}
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-2xl bg-white p-5 text-lg text-ink-soft ring-1 ring-line">{t.empty}</p>
      )}
    </div>
  );
}
