import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { activityBySlug, type ArtworkDetail, type StudioState } from '@masaqy/contracts';
import { StudioBoard } from '@/components/activities/studio-board';
import { centerHref } from '@/lib/activities';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Creativity Studio (§5.9). ?artwork= reopens a saved picture. */
export default async function Studio({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ artwork?: string }>;
}) {
  const { lang } = await params;
  const { artwork: artworkId } = await searchParams;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const saved =
    artworkId && UUID.test(artworkId)
      ? await asChild<ArtworkDetail>(`/play/artworks/${artworkId}`)
      : null;
  const artwork =
    saved?.ok && saved.data.kind === 'STUDIO'
      ? { id: saved.data.id, title: saved.data.title, state: saved.data.state as StudioState }
      : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-play text-3xl font-bold text-plum-700">
          {activityBySlug('creativity-studio')!.name[lang]}
        </h1>
        <Link href={centerHref(lang)} className="font-semibold text-blue-600 hover:underline">
          {dict.kids.center.detail.back}
        </Link>
      </div>
      <StudioBoard
        key={artwork?.id ?? 'new'}
        t={dict.kids.board}
        artwork={artwork}
        myWorkHref={centerHref(lang, 'my-work')}
        myWorkLabel={dict.kids.myWork.title}
      />
    </div>
  );
}
