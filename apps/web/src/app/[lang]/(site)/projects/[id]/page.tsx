import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { PublicProject } from '@masaqy/contracts';
import { SiteBanner, bannerLinkClass } from '@/components/site/site-banner';
import { OfflineNotice } from '@/components/site/offline-notice';
import { formatDate } from '@/lib/datetime';
import { callGateway } from '@/lib/gateway';
import { getDictionary, isLocale } from '@/lib/i18n';
import { isPublicApiOffline } from '@/lib/public-api-mode';

type Props = { params: Promise<{ lang: string; id: string }> };

const load = (id: string) => callGateway<PublicProject>(`/catalog/projects/${id}`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) return {};
  if (isPublicApiOffline) return { robots: { index: false } };
  const res = await load(id);
  // children's projects are not indexed by search engines: consent can be withdrawn any time
  return res.ok
    ? {
        title: res.data.title,
        description: res.data.description.slice(0, 160),
        robots: { index: false },
      }
    : { robots: { index: false } };
}

/** One project from the gallery: its photos and the child's own words. */
export default async function ProjectPage({ params }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const dict = await getDictionary(lang);
  if (isPublicApiOffline) {
    return (
      <div className="py-10">
        <OfflineNotice
          title={dict.site.offline.title}
          body={dict.site.offline.gallery}
          href={`/${lang}/projects`}
          action={dict.site.gallery.back}
        />
      </div>
    );
  }
  const res = await load(id);
  if (!res.ok) notFound();
  const p = res.data;
  const t = dict.site.gallery;

  return (
    <div className="space-y-8 pb-10">
      <SiteBanner
        before={
          <Link href={`/${lang}/projects`} className={bannerLinkClass}>
            {t.back}
          </Link>
        }
        title={p.title}
        lead={
          <>
            {dict.projectCategories[p.category]}
            {p.childName ? ` · ${t.by.replace('{name}', p.childName)}` : ''}
          </>
        }
      />
      <div className="grid gap-8 lg:grid-cols-[3fr_2fr]">
        <ul className="grid gap-4 sm:grid-cols-2">
          {p.images.map((img, i) => (
            <li key={img.id} className={i === 0 ? 'sm:col-span-2' : undefined}>
              <img
                src={`/api/projects/${p.id}/images/${img.id}`}
                alt={t.photo.replace('{n}', String(i + 1)).replace('{title}', p.title)}
                className="w-full rounded-[1.5rem] object-cover ring-1 ring-line"
              />
            </li>
          ))}
        </ul>
        <div className="space-y-4">
          {p.description ? (
            <p className="max-w-[60ch] text-lg leading-relaxed whitespace-pre-line">
              {p.description}
            </p>
          ) : null}
          <p className="text-sm text-ink-muted">
            {t.published.replace('{date}', formatDate(p.publishedAt, lang))}
          </p>
        </div>
      </div>
    </div>
  );
}
