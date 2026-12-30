import Link from 'next/link';
import { notFound } from 'next/navigation';
import { formatSar } from '@masaqy/contracts';
import { Badge, buttonVariants } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import type { AdminCourseRow } from '../catalog-data';

export default async function AdminCourses({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.admin;
  const res = await asStaff<AdminCourseRow[]>('/admin/catalog/courses');
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-plum-700">{t.nav.courses}</h1>
        <Link href={`/${lang}/admin/courses/new`} className={buttonVariants({ size: 'sm' })}>
          {t.catalog.newCourse}
        </Link>
      </div>
      {res.data.length ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-white">
          {res.data.map((c) => (
            <li key={c.id}>
              <Link
                href={`/${lang}/admin/courses/${c.id}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-paper"
              >
                <span>
                  <span className="block font-semibold">{tr(c.name, lang)}</span>
                  <span className="block text-sm text-ink-muted">{tr(c.program.name, lang)}</span>
                </span>
                <span className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                  <span dir="ltr">{formatSar(c.priceHalalas, lang)}</span>
                  <Badge tone={c.published ? 'success' : 'warning'}>
                    {c.published ? t.common.published : t.common.draft}
                  </Badge>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted">{t.common.empty}</p>
      )}
    </div>
  );
}
