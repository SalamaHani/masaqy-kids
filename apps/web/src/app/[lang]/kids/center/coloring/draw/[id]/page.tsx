import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { ArtworkDetail, ColoringState, ColoringTemplateView } from '@masaqy/contracts';
import { ColoringBoard } from '@/components/activities/coloring-board';
import { centerHref } from '@/lib/activities';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Smart Coloring, screen 3 (§5.2): the board. ?artwork= reopens a saved work to finish it. */
export default async function ColoringDraw({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string; id: string }>;
  searchParams: Promise<{ artwork?: string }>;
}) {
  const { lang, id } = await params;
  const { artwork: artworkId } = await searchParams;
  if (!isLocale(lang) || !UUID.test(id)) notFound();
  const dict = await getDictionary(lang);
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const [tpl, saved] = await Promise.all([
    asChild<ColoringTemplateView>(`/play/coloring/templates/${id}`),
    artworkId && UUID.test(artworkId)
      ? asChild<ArtworkDetail>(`/play/artworks/${artworkId}`)
      : null,
  ]);
  if (!tpl.ok) {
    if (tpl.status === 403)
      return (
        <p className="rounded-2xl bg-white p-5 text-lg ring-1 ring-line">
          {dict.kids.board.membersOnly}
        </p>
      );
    notFound();
  }
  const artwork =
    saved?.ok && saved.data.kind === 'COLORING' && saved.data.templateId === id
      ? { id: saved.data.id, title: saved.data.title, state: saved.data.state as ColoringState }
      : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-play text-3xl font-bold text-plum-700">{tpl.data.title[lang]}</h1>
        <Link
          href={centerHref(lang, 'coloring')}
          className="font-semibold text-blue-600 hover:underline"
        >
          {dict.kids.coloring.back}
        </Link>
      </div>
      <ColoringBoard
        // a different saved work starts a fresh board
        key={artwork?.id ?? 'new'}
        t={dict.kids.board}
        template={tpl.data}
        title={tpl.data.title[lang]}
        artwork={artwork}
        myWorkHref={centerHref(lang, 'my-work')}
        myWorkLabel={dict.kids.myWork.title}
      />
    </div>
  );
}
