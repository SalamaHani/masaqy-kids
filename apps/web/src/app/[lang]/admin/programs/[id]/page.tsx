import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Program } from '@masaqy/contracts';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { mediaOptions } from '../../catalog-data';
import { DeleteCatalogForm, ProgramForm } from '../../catalog-forms';

type Props = {
  params: Promise<{ lang: string; id: string }>;
  searchParams: Promise<{ created?: string }>;
};

/** /admin/programs/new creates; /admin/programs/<id> edits. */
export default async function AdminProgram({ params, searchParams }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const isNew = id === 'new';
  if (!isNew && !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.admin;
  const [res, media, { created }] = await Promise.all([
    isNew ? null : asStaff<Program>(`/admin/catalog/programs/${id}`),
    mediaOptions(lang),
    searchParams,
  ]);
  if (res && !res.ok) notFound();
  const program = res?.ok ? res.data : undefined;

  return (
    <div className="space-y-5">
      <Link
        href={`/${lang}/admin/programs`}
        className="text-sm font-medium text-blue-600 hover:underline"
      >
        {t.common.back}
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-plum-700">
          {program ? tr(program.name, lang) : t.catalog.newProgram}
        </h1>
        {program?.published ? (
          <Link
            href={`/${lang}/programs/${program.slug}`}
            className="text-sm font-medium text-blue-600 hover:underline"
          >
            {t.catalog.view}
          </Link>
        ) : null}
      </div>
      {created ? (
        <p role="status" className="rounded-xl bg-success-bg px-3 py-2 text-sm text-success">
          {t.catalog.created}
        </p>
      ) : null}
      <div className="rounded-card border border-line bg-white p-5">
        <ProgramForm
          key={program?.id ?? 'new'}
          t={t}
          c={dict.catalog}
          lang={lang}
          program={program}
          media={media}
        />
      </div>
      {program ? (
        <DeleteCatalogForm
          t={t}
          lang={lang}
          kind="programs"
          id={program.id}
          label={t.catalog.deleteProgram}
        />
      ) : null}
    </div>
  );
}
