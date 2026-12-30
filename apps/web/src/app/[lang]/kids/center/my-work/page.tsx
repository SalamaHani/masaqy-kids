import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ARTWORKS_PER_CHILD, type ArtworkView } from '@masaqy/contracts';
import { Badge, Button, buttonVariants } from '@masaqy/ui';
import { KidsNav } from '@/components/kids/kids-ui';
import { centerHref } from '@/lib/activities';
import { formatDate } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';
import { deleteArtworkAction } from './actions';

/** "My work" (§5.2): everything the child saved, private to them and their parent; reopen or delete. */
export default async function MyWork({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.kids.myWork;
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const res = await asChild<ArtworkView[]>('/play/artworks');
  const works = res.ok ? res.data : [];

  const openHref = (w: ArtworkView) =>
    w.kind === 'STUDIO'
      ? `${centerHref(lang, 'studio')}?artwork=${w.id}`
      : w.templateId
        ? `${centerHref(lang, `coloring/draw/${w.templateId}`)}?artwork=${w.id}`
        : null;

  return (
    <div className="space-y-6">
      <KidsNav t={dict.kids.nav} lang={lang} current="center" />
      <Link
        href={centerHref(lang)}
        className="inline-block font-semibold text-blue-600 hover:underline"
      >
        {dict.kids.center.detail.back}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-play text-4xl font-bold text-plum-700">{t.title}</h1>
          <p className="mt-2 max-w-[65ch] text-lg text-ink-soft">{t.lead}</p>
        </div>
        <p className="font-semibold text-ink-muted">
          {t.count
            .replace('{n}', String(works.length))
            .replace('{max}', String(ARTWORKS_PER_CHILD))}
        </p>
      </div>
      {works.length ? (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {works.map((w) => {
            const href = openHref(w);
            return (
              <li
                key={w.id}
                className="flex flex-col gap-3 rounded-[1.75rem] bg-white p-3 ring-1 ring-line"
              >
                {/* the child's own picture, served through our route with their cookie */}
                <img
                  src={`/api/play/artworks/${w.id}/image?v=${encodeURIComponent(w.updatedAt)}`}
                  alt={w.title}
                  className="aspect-[4/3] w-full rounded-2xl bg-white object-contain ring-1 ring-line"
                />
                <div className="flex items-center justify-between gap-2 px-1">
                  <span className="font-play text-lg font-bold">{w.title}</span>
                  <Badge tone={w.kind === 'STUDIO' ? 'sky' : 'plum'}>
                    {w.kind === 'STUDIO' ? t.studio : t.coloring}
                  </Badge>
                </div>
                <p className="px-1 text-sm text-ink-muted">{formatDate(w.updatedAt, lang)}</p>
                <div className="mt-auto flex flex-wrap items-center gap-2 px-1 pb-1">
                  {href ? (
                    <Link href={href} className={buttonVariants({})}>
                      {t.open}
                    </Link>
                  ) : null}
                  <details className="group">
                    <summary className="cursor-pointer list-none rounded-xl px-3 py-2 font-semibold text-danger hover:bg-danger-bg">
                      {t.delete}
                    </summary>
                    <form action={deleteArtworkAction} className="mt-2 flex items-center gap-2">
                      <input type="hidden" name="id" value={w.id} />
                      <input type="hidden" name="lang" value={lang} />
                      <span className="text-sm">{t.deleteConfirm}</span>
                      <Button type="submit" size="sm" intent="danger">
                        {t.delete}
                      </Button>
                    </form>
                  </details>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="space-y-4 rounded-2xl bg-white p-6 text-center ring-1 ring-line">
          <p className="text-lg text-ink-soft">{t.empty}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link href={centerHref(lang, 'coloring')} className={buttonVariants({ size: 'lg' })}>
              {dict.kids.coloring.title}
            </Link>
            <Link
              href={centerHref(lang, 'studio')}
              className={buttonVariants({ size: 'lg', intent: 'outline' })}
            >
              {dict.kids.board.studioTitle}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
