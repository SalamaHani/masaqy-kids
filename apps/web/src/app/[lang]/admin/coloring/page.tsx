import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { AdminColoringTemplate, ColoringCategoryView } from '@masaqy/contracts';
import { Badge, cn } from '@masaqy/ui';
import { ArtPreview } from '@/components/activities/art';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { TemplateDeleteForm, TemplateToggle, TemplateUploadForm } from './coloring-forms';

/** Smart Coloring library (§5.2): staff upload drawings, sort them by category and age, publish them. */
export default async function AdminColoring({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ category?: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { category } = await searchParams;
  const t = (await getDictionary(lang)).admin;
  const c = t.coloring;
  const catId = category && /^[0-9a-f-]{36}$/.test(category) ? category : undefined;
  const [cats, list] = await Promise.all([
    asStaff<ColoringCategoryView[]>('/admin/activities/coloring/categories'),
    asStaff<AdminColoringTemplate[]>(
      `/admin/activities/coloring/templates${catId ? `?categoryId=${catId}` : ''}`,
    ),
  ]);
  if (!cats.ok || !list.ok) return <p role="alert">{t.common.noPermission}</p>;
  const name = new Map(cats.data.map((x) => [x.id, x.name[lang]]));
  const base = `/${lang}/admin/coloring`;

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">{c.title}</h1>
        <p className="text-ink-soft">{c.lead}</p>
      </div>
      <div className="rounded-card border border-line bg-white p-5">
        <h2 className="mb-3 text-lg font-bold">{c.upload}</h2>
        <TemplateUploadForm t={t} lang={lang} categories={cats.data} />
      </div>

      <nav aria-label={c.category}>
        <ul className="flex flex-wrap gap-2">
          {[
            { id: '', label: c.all },
            ...cats.data.map((x) => ({ id: x.id, label: `${x.name[lang]} (${x.count})` })),
          ].map((x) => (
            <li key={x.id || 'all'}>
              <Link
                href={x.id ? `${base}?category=${x.id}` : base}
                aria-current={(catId ?? '') === x.id ? 'page' : undefined}
                className={cn(
                  'inline-flex min-h-9 items-center rounded-full px-3 text-sm font-semibold ring-1',
                  (catId ?? '') === x.id
                    ? 'bg-plum-600 text-white ring-plum-600'
                    : 'bg-white ring-line',
                )}
              >
                {x.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {list.data.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {list.data.map((tpl) => (
            <li key={tpl.id} className="space-y-3 rounded-card border border-line bg-white p-3">
              <ArtPreview
                art={tpl.art}
                className="aspect-square w-full rounded-xl ring-1 ring-line"
              />
              <div className="space-y-1">
                <p className="font-semibold">
                  {tpl.title.ar} · <span dir="ltr">{tpl.title.en}</span>
                </p>
                <p className="text-sm text-ink-muted">
                  {name.get(tpl.categoryId)} ·{' '}
                  {c.ages.replace('{min}', String(tpl.ageMin)).replace('{max}', String(tpl.ageMax))}{' '}
                  · {c.regions.replace('{n}', String(tpl.art.regions.length))}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={tpl.published ? 'success' : 'neutral'}>
                    {tpl.published ? c.published : c.draft}
                  </Badge>
                  <Badge tone={tpl.isFree ? 'sky' : 'sun'}>
                    {tpl.isFree ? c.free : c.membersOnly}
                  </Badge>
                </div>
              </div>
              <div className="flex flex-wrap items-start gap-2">
                <TemplateToggle
                  lang={lang}
                  id={tpl.id}
                  field="published"
                  value={!tpl.published}
                  label={tpl.published ? c.unpublish : c.publish}
                />
                <TemplateToggle
                  lang={lang}
                  id={tpl.id}
                  field="isFree"
                  value={!tpl.isFree}
                  label={tpl.isFree ? c.makeMembers : c.makeFree}
                />
              </div>
              <details>
                <summary className="cursor-pointer text-sm font-semibold text-danger">
                  {t.common.delete}
                </summary>
                <div className="mt-2 space-y-2">
                  <p className="text-xs text-ink-muted">{c.deleteHint}</p>
                  <TemplateDeleteForm t={t} lang={lang} id={tpl.id} />
                </div>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-soft">{c.empty}</p>
      )}
    </div>
  );
}
