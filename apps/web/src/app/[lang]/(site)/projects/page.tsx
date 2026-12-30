import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PROJECT_CATEGORIES, type ProjectCategory, type PublicProject } from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import { SiteBanner } from '@/components/site/site-banner';
import { formatDate } from '@/lib/datetime';
import { callGateway } from '@/lib/gateway';
import { getDictionary, isLocale } from '@/lib/i18n';
import { pageMetadata } from '@/lib/seo';

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ field?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = (await getDictionary(lang)).site.gallery;
  return pageMetadata(lang, '/projects', t.title, t.intro);
}

/**
 * Projects gallery (requirements §4.8). Never cached: the service checks the parents' consents on
 * every request, so a withdrawn consent removes a project from this page at once.
 */
export default async function ProjectsGallery({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const field = (await searchParams).field;
  const category = PROJECT_CATEGORIES.find((c) => c === field) as ProjectCategory | undefined;
  const [dict, res] = await Promise.all([
    getDictionary(lang),
    callGateway<PublicProject[]>(`/catalog/projects${category ? `?category=${category}` : ''}`),
  ]);
  const t = dict.site.gallery;
  const cats = dict.projectCategories;
  const tab = (c: ProjectCategory | undefined, label: string) => (
    <li key={c ?? 'all'}>
      <Link
        href={`/${lang}/projects${c ? `?field=${c}` : ''}`}
        aria-current={c === category ? 'page' : undefined}
        className={cn(
          'inline-flex min-h-11 items-center rounded-full px-4 font-semibold ring-1 ring-line',
          c === category
            ? 'bg-plum-600 text-white ring-plum-600'
            : 'bg-white text-plum-700 hover:ring-plum-300',
        )}
      >
        {label}
      </Link>
    </li>
  );

  return (
    <div className="space-y-8 pb-10">
      <SiteBanner title={t.title} lead={t.intro} />
      <nav aria-label={t.filter}>
        <ul className="flex flex-wrap gap-2">
          {tab(undefined, t.all)}
          {PROJECT_CATEGORIES.map((c) => tab(c, cats[c]))}
        </ul>
      </nav>
      {!res.ok ? (
        <p role="status" className="rounded-card bg-paper p-6 text-ink-soft">
          {t.unavailable}
        </p>
      ) : res.data.length ? (
        <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {res.data.map((p) => (
            <li key={p.id}>
              <Link
                href={`/${lang}/projects/${p.id}`}
                className="group flex h-full flex-col overflow-hidden rounded-[1.75rem] bg-white ring-1 ring-line transition-shadow hover:shadow-lg hover:ring-plum-200"
              >
                {p.images[0] ? (
                  <img
                    src={`/api/projects/${p.id}/images/${p.images[0].id}`}
                    alt=""
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : null}
                <span className="flex flex-1 flex-col gap-2 p-5">
                  <span className="text-sm font-semibold text-blue-600">{cats[p.category]}</span>
                  <span className="font-play text-xl font-bold text-plum-700 group-hover:underline">
                    {p.title}
                  </span>
                  {p.childName ? (
                    <span className="text-sm text-ink-soft">
                      {t.by.replace('{name}', p.childName)}
                    </span>
                  ) : null}
                  <span className="mt-auto text-xs text-ink-muted">
                    {t.published.replace('{date}', formatDate(p.publishedAt, lang))}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-card bg-paper p-6 text-ink-soft">{t.none}</p>
      )}
    </div>
  );
}
