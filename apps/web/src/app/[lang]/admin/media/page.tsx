import { notFound } from 'next/navigation';
import type { Localized } from '@masaqy/contracts';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { MediaDeleteForm, MediaUploadForm } from '../admin-forms';

interface Asset {
  id: string;
  width: number | null;
  height: number | null;
  size: number;
  alt: Localized;
}

export default async function AdminMedia({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).admin;
  const res = await asStaff<{ items: Asset[] }>('/admin/cms/media?take=100');
  if (!res.ok) return <p role="alert">{t.common.noPermission}</p>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-plum-700">{t.nav.media}</h1>
      <p className="text-ink-soft">{t.media.intro}</p>
      <div className="rounded-card border border-line bg-white p-5">
        <MediaUploadForm t={t} lang={lang} />
      </div>
      {res.data.items.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {res.data.items.map((a) => (
            <li key={a.id} className="space-y-3 rounded-card border border-line bg-white p-3">
              {/* a plain <img>: served by our own media route */}
              <img
                src={`/api/media/${a.id}`}
                alt={tr(a.alt, lang)}
                width={a.width ?? undefined}
                height={a.height ?? undefined}
                className="aspect-video w-full rounded-xl object-cover"
              />
              <p className="text-sm">{tr(a.alt, lang)}</p>
              <p className="text-xs text-ink-muted" dir="ltr">
                {a.width && a.height ? `${a.width}×${a.height} · ` : ''}
                {Math.round(a.size / 1024)} KB
              </p>
              <MediaDeleteForm t={t} lang={lang} id={a.id} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted">{t.common.empty}</p>
      )}
    </div>
  );
}
