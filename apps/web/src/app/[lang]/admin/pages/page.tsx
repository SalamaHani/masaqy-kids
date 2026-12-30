import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Localized } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';

interface PageRow {
  key: string;
  title: Localized;
  published: boolean;
  updatedAt: string;
  sectionCount: number;
}

export default async function AdminPages({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).admin;
  const res = await asStaff<PageRow[]>('/admin/cms/pages');
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;
  const fmt = new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB', {
    dateStyle: 'medium',
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-plum-700">{t.nav.pages}</h1>
      <p className="text-ink-soft">{t.pages.intro}</p>
      <ul className="divide-y divide-line rounded-card border border-line bg-white">
        {res.data.map((p) => (
          <li key={p.key}>
            <Link
              href={`/${lang}/admin/pages/${p.key}`}
              className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-paper"
            >
              <span className="font-semibold">
                {t.pages.keys[p.key as keyof typeof t.pages.keys] ?? p.key}
              </span>
              <span className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
                <Badge tone={p.published ? 'success' : 'warning'}>
                  {p.published ? t.common.published : t.common.draft}
                </Badge>
                {t.pages.sections.replace('{n}', String(p.sectionCount))}
                <span>
                  · {t.common.lastUpdate}: {fmt.format(new Date(p.updatedAt))}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
