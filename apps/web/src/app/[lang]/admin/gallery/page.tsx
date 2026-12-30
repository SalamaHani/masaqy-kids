import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ProjectView } from '@masaqy/contracts';
import { Badge, cn } from '@masaqy/ui';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ status?: string }> };
const TABS = ['SUBMITTED', 'APPROVED', 'REJECTED'] as const;

/** Projects waiting for review, published, or not accepted. */
export default async function AdminGallery({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const want = (await searchParams).status;
  const status = TABS.find((s) => s === want) ?? 'SUBMITTED';
  const [dict, res] = await Promise.all([
    getDictionary(lang),
    asStaff<ProjectView[]>(`/admin/catalog/gallery?status=${status}`),
  ]);
  const t = dict.admin;
  if (!res.ok)
    return <p role="alert">{res.status === 403 ? t.common.noPermission : t.common.error}</p>;
  const g = t.gallery;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">{g.title}</h1>
        <p className="max-w-[75ch] text-ink-soft">{g.intro}</p>
      </header>
      <nav aria-label={g.title}>
        <ul className="flex flex-wrap gap-2">
          {TABS.map((s) => (
            <li key={s}>
              <Link
                href={`/${lang}/admin/gallery?status=${s}`}
                aria-current={s === status ? 'page' : undefined}
                className={cn(
                  'inline-block rounded-full px-4 py-2 text-sm font-medium',
                  s === status
                    ? 'bg-plum-600 text-white'
                    : 'bg-white ring-1 ring-line hover:bg-plum-50',
                )}
              >
                {g.tabs[s]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {res.data.length ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-white">
          {res.data.map((p) => (
            <li key={p.id}>
              <Link
                href={`/${lang}/admin/gallery/${p.id}`}
                className="flex flex-wrap items-center gap-4 p-4 hover:bg-paper"
              >
                {p.images[0] ? (
                  <img
                    src={`/api/admin/gallery-images/${p.images[0].id}`}
                    alt=""
                    className="size-16 rounded-lg object-cover"
                  />
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{p.title}</span>
                  <span className="block text-sm text-ink-muted">
                    {dict.projectCategories[p.category]} · {g.child.replace('{name}', p.childName)}{' '}
                    · {formatDateTime(p.createdAt, lang)}
                  </span>
                </span>
                {p.status === 'APPROVED' ? (
                  <Badge tone={p.publiclyVisible ? 'success' : 'warning'}>
                    {p.publiclyVisible ? g.visibleNow : g.hiddenNow}
                  </Badge>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted">{g.none}</p>
      )}
    </div>
  );
}
