import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Badge, buttonVariants } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import type { AdminProgramRow } from '../catalog-data';

export default async function AdminPrograms({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.admin;
  const res = await asStaff<AdminProgramRow[]>('/admin/catalog/programs');
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-plum-700">{t.nav.programs}</h1>
        <Link href={`/${lang}/admin/programs/new`} className={buttonVariants({ size: 'sm' })}>
          {t.catalog.newProgram}
        </Link>
      </div>
      <ul className="divide-y divide-line rounded-card border border-line bg-white">
        {res.data.map((p) => (
          <li key={p.id}>
            <Link
              href={`/${lang}/admin/programs/${p.id}`}
              className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-paper"
            >
              <span className="font-semibold">{tr(p.name, lang)}</span>
              <span className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                <Badge tone="plum">{dict.catalog.fields[p.field]}</Badge>
                {p.featured ? <Badge tone="sun">{dict.catalog.featuredBadge}</Badge> : null}
                <Badge tone={p.published ? 'success' : 'warning'}>
                  {p.published ? t.common.published : t.common.draft}
                </Badge>
                {t.catalog.courseCount.replace('{n}', String(p.courseCount))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
