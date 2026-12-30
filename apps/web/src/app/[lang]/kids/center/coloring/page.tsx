import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { ColoringCategoryView } from '@masaqy/contracts';
import { ActivityIcon } from '@/components/activities/activity-icon';
import { KidsNav } from '@/components/kids/kids-ui';
import { centerHref } from '@/lib/activities';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

/** Smart Coloring, screen 1 (§5.2): the categories. */
export default async function ColoringCategories({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.kids.coloring;
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const res = await asChild<ColoringCategoryView[]>('/play/coloring/categories');
  const cats = res.ok ? res.data : [];

  return (
    <div className="space-y-6">
      <KidsNav t={dict.kids.nav} lang={lang} current="center" />
      <Link
        href={centerHref(lang)}
        className="inline-block font-semibold text-blue-600 hover:underline"
      >
        {dict.kids.center.detail.back}
      </Link>
      <div>
        <h1 className="font-play text-4xl font-bold text-plum-700">{t.title}</h1>
        <p className="mt-2 text-lg text-ink-soft">{t.pickCategory}</p>
      </div>
      {cats.length ? (
        <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
          {cats.map((c, i) => (
            <li key={c.id}>
              <Link
                href={centerHref(lang, `coloring/${c.slug}`)}
                className="flex h-full flex-col items-center gap-3 rounded-[1.75rem] bg-white p-5 text-center ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-plum-200"
              >
                <span
                  className={
                    [
                      'bg-plum-100 text-plum-700',
                      'bg-sky-200 text-blue-600',
                      'bg-sun-300/60 text-sun-700',
                      'bg-lilac-100 text-violet-800',
                    ][i % 4]! + ' grid size-20 place-items-center rounded-3xl'
                  }
                >
                  <ActivityIcon name={c.icon} className="size-10" />
                </span>
                <span className="font-play text-xl font-bold">{c.name[lang]}</span>
                <span className="text-sm text-ink-muted">
                  {t.drawings.replace('{n}', String(c.count))}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl bg-white p-5 text-lg text-ink-soft ring-1 ring-line">{t.empty}</p>
      )}
    </div>
  );
}
