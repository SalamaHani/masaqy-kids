import { notFound, redirect } from 'next/navigation';
import { activityBySlug, type ActivityProgress } from '@masaqy/contracts';
import { CodeGame } from '@/components/activities/games/code-game';
import { ColorsShapesGame } from '@/components/activities/games/colors-shapes';
import { MemoryGame } from '@/components/activities/games/memory-match';
import { ScienceLab } from '@/components/activities/games/science-lab';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

const GAMES = [
  'colors-shapes',
  'memory-match',
  'maze-coding',
  'virtual-robotics',
  'science-lab',
] as const;
type Game = (typeof GAMES)[number];

/** The level games and the science lab (Step 19): the child's saved progress opens the next level. */
export default async function GamePage({
  params,
}: {
  params: Promise<{ lang: string; slug: string }>;
}) {
  const { lang, slug } = await params;
  if (!isLocale(lang) || !GAMES.includes(slug as Game)) notFound();
  const game = slug as Game;
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const dict = await getDictionary(lang);
  const res = await asChild<ActivityProgress>(`/play/progress/${game}`);
  const progress = res.ok ? res.data.results : [];
  const title = activityBySlug(game)!.name[lang];
  const t = dict.kids.games;
  const common = { t, lang, title, progress };

  switch (game) {
    case 'colors-shapes':
      return <ColorsShapesGame {...common} />;
    case 'memory-match':
      return <MemoryGame {...common} m={dict.kids.memory} />;
    case 'maze-coding':
      return <CodeGame {...common} variant="maze" c={dict.kids.code} />;
    case 'virtual-robotics':
      return <CodeGame {...common} variant="robotics" c={dict.kids.code} />;
    case 'science-lab':
      return <ScienceLab {...common} s={dict.kids.science} />;
  }
}
