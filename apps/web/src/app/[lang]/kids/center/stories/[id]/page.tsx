import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { StoryView } from '@masaqy/contracts';
import { StoryReader } from '@/components/activities/games/story-reader';
import { centerHref } from '@/lib/activities';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export default async function Story({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !UUID.test(id)) notFound();
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const dict = await getDictionary(lang);
  const t = dict.kids.stories;
  const res = await asChild<StoryView>(`/play/stories/${id}`);
  if (!res.ok && res.status === 404) notFound();
  if (!res.ok)
    return (
      <div className="space-y-4 rounded-3xl bg-white p-8 text-center ring-1 ring-line">
        <p className="text-lg">{res.status === 403 ? t.lockedHint : dict.kids.games.saveError}</p>
        <Link
          href={centerHref(lang, 'stories')}
          className="font-semibold text-blue-600 hover:underline"
        >
          {t.back}
        </Link>
      </div>
    );
  return (
    <StoryReader
      story={res.data}
      t={t}
      g={dict.kids.games}
      lang={lang}
      backHref={centerHref(lang, 'stories')}
    />
  );
}
