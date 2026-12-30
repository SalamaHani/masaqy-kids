import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SECTION_TYPES, type CmsPage } from '@masaqy/contracts';
import { Badge, Button, Select } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { addSectionAction, deleteSectionAction, moveSectionAction } from '../../actions';
import { PageMetaForm, SectionEditor, type MediaOption } from '../../admin-forms';

export default async function AdminPageEditor({
  params,
}: {
  params: Promise<{ lang: string; key: string }>;
}) {
  const { lang, key } = await params;
  if (!isLocale(lang) || !/^[a-z-]{2,32}$/.test(key)) notFound();
  const t = (await getDictionary(lang)).admin;
  const [pageRes, mediaRes] = await Promise.all([
    asStaff<CmsPage>(`/admin/cms/pages/${key}`),
    asStaff<{ items: { id: string; alt: { ar: string; en: string } }[] }>(
      '/admin/cms/media?take=100',
    ),
  ]);
  if (!pageRes.ok) notFound();
  const page = pageRes.data;
  const media: MediaOption[] = mediaRes.ok
    ? mediaRes.data.items.map((m) => ({ id: m.id, label: tr(m.alt, lang) || m.id }))
    : [];
  const ids = page.sections.map((s) => s.id);
  const swapped = (i: number, j: number) => {
    const a = [...ids];
    [a[i], a[j]] = [a[j]!, a[i]!];
    return a.join(',');
  };
  const hidden = (fields: Record<string, string>) =>
    Object.entries(fields).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />);

  return (
    <div className="space-y-6">
      <Link
        href={`/${lang}/admin/pages`}
        className="text-sm font-medium text-blue-600 hover:underline"
      >
        {t.common.back}
      </Link>
      <h1 className="text-2xl font-bold text-plum-700">
        {t.pages.keys[key as keyof typeof t.pages.keys] ?? key}
      </h1>

      <section className="rounded-card border border-line bg-white p-5">
        <h2 className="mb-4 text-lg font-semibold">{t.pages.meta}</h2>
        <PageMetaForm t={t} lang={lang} page={page} />
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">{t.pages.sectionsTitle}</h2>
        {page.sections.map((s, i) => (
          <details
            key={s.id}
            className="rounded-card border border-line bg-white"
            open={page.sections.length <= 2}
          >
            <summary className="flex cursor-pointer flex-wrap items-center gap-2 p-4">
              <span className="font-semibold">
                {tr((s.content as { heading?: { ar: string; en: string } }).heading, lang) || s.key}
              </span>
              <Badge tone="blue">{t.pages.types[s.type]}</Badge>
              {!s.visible ? <Badge tone="neutral">{t.common.hidden}</Badge> : null}
            </summary>
            <div className="space-y-4 border-t border-line p-4">
              <div className="flex flex-wrap gap-2">
                <form action={moveSectionAction}>
                  {hidden({ lang, pageKey: key, order: i > 0 ? swapped(i, i - 1) : '' })}
                  <Button type="submit" size="sm" intent="outline" disabled={i === 0}>
                    {t.common.moveUp}
                  </Button>
                </form>
                <form action={moveSectionAction}>
                  {hidden({
                    lang,
                    pageKey: key,
                    order: i < ids.length - 1 ? swapped(i, i + 1) : '',
                  })}
                  <Button type="submit" size="sm" intent="outline" disabled={i === ids.length - 1}>
                    {t.common.moveDown}
                  </Button>
                </form>
                <details className="ms-auto">
                  <summary className="cursor-pointer text-sm font-medium text-danger">
                    {t.pages.deleteSection}
                  </summary>
                  <form action={deleteSectionAction} className="mt-2">
                    {hidden({ lang, pageKey: key, id: s.id })}
                    <Button type="submit" size="sm" intent="danger">
                      {t.pages.confirmDelete}
                    </Button>
                  </form>
                </details>
              </div>
              <SectionEditor t={t} lang={lang} pageKey={key} section={s} media={media} />
            </div>
          </details>
        ))}
        <form
          action={addSectionAction}
          className="flex flex-wrap items-end gap-2 rounded-card border-2 border-dashed border-line-strong p-4"
        >
          {hidden({ lang, pageKey: key })}
          <label className="flex flex-col gap-1 text-sm font-medium">
            {t.pages.sectionType}
            <Select name="type" defaultValue="TEXT" className="w-48">
              {SECTION_TYPES.map((ty) => (
                <option key={ty} value={ty}>
                  {t.pages.types[ty]}
                </option>
              ))}
            </Select>
          </label>
          <Button type="submit" size="sm" intent="soft">
            {t.pages.addSection}
          </Button>
        </form>
      </section>
    </div>
  );
}
