import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AdminStory } from '@masaqy/contracts';
import { Badge, buttonVariants } from '@masaqy/ui';
import { SceneView } from '@/components/activities/scene';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { StoryDeleteForm, StoryToggle } from './story-forms';

/** Smart Stories library (§5.8): staff write stories and publish them. */
export default async function AdminStories({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).admin;
  const s = t.stories;
  const res = await asStaff<AdminStory[]>('/admin/activities/stories');
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;
  const base = `/${lang}/admin/stories`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-plum-700">{s.title}</h1>
          <p className="text-ink-soft">{s.lead}</p>
        </div>
        <Link href={`${base}/new`} className={buttonVariants()}>
          {s.new}
        </Link>
      </div>
      {res.data.length ? (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {res.data.map((x) => (
            <li key={x.id} className="overflow-hidden rounded-card border border-line bg-white">
              <SceneView scene={x.cover} className="aspect-[8/5] w-full" />
              <div className="space-y-3 p-4">
                <div className="flex flex-wrap gap-2">
                  <Badge tone={x.published ? 'success' : 'neutral'}>
                    {x.published ? s.published : s.draft}
                  </Badge>
                  <Badge tone={x.isFree ? 'blue' : 'warning'}>
                    {x.isFree ? s.free : s.membersOnly}
                  </Badge>
                  <span className="text-sm text-ink-muted">
                    {s.ages.replace('{min}', String(x.ageMin)).replace('{max}', String(x.ageMax))} ·{' '}
                    {s.pagesCount.replace('{n}', String(x.pages))}
                  </span>
                </div>
                <h2 className="text-lg font-bold">{x.title[lang]}</h2>
                <p className="text-sm text-ink-soft">{x.summary[lang]}</p>
                <div className="flex flex-wrap items-start gap-2">
                  <Link
                    href={`${base}/${x.id}`}
                    className={buttonVariants({ intent: 'outline', size: 'sm' })}
                  >
                    {s.edit}
                  </Link>
                  <StoryToggle
                    lang={lang}
                    id={x.id}
                    field="published"
                    value={!x.published}
                    label={x.published ? s.unpublish : s.publish}
                  />
                  <StoryToggle
                    lang={lang}
                    id={x.id}
                    field="isFree"
                    value={!x.isFree}
                    label={x.isFree ? s.membersOnly : s.free}
                  />
                  <StoryDeleteForm t={t} lang={lang} id={x.id} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-card border border-line bg-white p-6">{s.empty}</p>
      )}
      <p className="text-sm text-ink-muted">{s.deleteHint}</p>
    </div>
  );
}
