'use client';

import { useEffect, useRef, useState } from 'react';
import { LEVEL_COUNTS, type ActivityResultView, type SceneActor } from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import { ActorIcon } from '../scene';
import { StudioShape } from '../stickers';
import {
  fill,
  GameHeader,
  LevelDone,
  LevelMap,
  shuffle,
  SoundToggle,
  useGame,
  useSound,
  type GamesT,
} from './game-kit';

type Theme = 'nature' | 'space' | 'shapes';
type Face =
  { a: SceneActor } | { shape: 'rect' | 'circle' | 'triangle' | 'star' | 'heart'; c: string };

const THEMES: Record<Theme, Face[]> = {
  nature: (
    [
      'cat',
      'fish',
      'bird',
      'flower',
      'tree',
      'sun',
      'cloud',
      'moon',
      'star',
      'heart',
    ] as SceneActor[]
  ).map((a) => ({ a })),
  space: (
    [
      'rocket',
      'planet',
      'moon',
      'star',
      'sun',
      'robot',
      'kid',
      'bulb',
      'car',
      'book',
    ] as SceneActor[]
  ).map((a) => ({ a })),
  shapes: (['rect', 'circle', 'triangle', 'star', 'heart'] as const).flatMap((shape) => [
    { shape, c: '#e53935' },
    { shape, c: '#1e88e5' },
  ]),
};
const THEME_ICON: Record<Theme, SceneActor> = { nature: 'cat', space: 'rocket', shapes: 'star' };

/** pairs and columns per level; the first two show every card for a moment first */
const LEVELS = [
  { pairs: 3, cols: 3, peek: true },
  { pairs: 4, cols: 4, peek: true },
  { pairs: 6, cols: 4, peek: false },
  { pairs: 8, cols: 4, peek: false },
  { pairs: 10, cols: 5, peek: false },
  { pairs: 10, cols: 5, peek: false },
];

interface Card {
  id: number;
  face: number;
}

function FaceView({ f }: { f: Face }) {
  if ('a' in f) return <ActorIcon a={f.a} className="size-4/5" />;
  return (
    <svg viewBox="0 0 100 100" className="size-4/5" aria-hidden="true">
      <StudioShape item={{ k: 'shape', shape: f.shape, x: 50, y: 50, s: 70, c: f.c }} />
    </svg>
  );
}

/** Memory game (§5.4): flip two cards, keep the pairs, count the tries; the child's level is saved. */
export function MemoryGame({
  t,
  m,
  lang,
  title,
  progress,
}: {
  t: GamesT;
  m: Dictionary['kids']['memory'];
  lang: Locale;
  title: string;
  progress: ActivityResultView[];
}) {
  const count = LEVEL_COUNTS['memory-match']!;
  const game = useGame('memory-match', progress);
  const sound = useSound();
  const [theme, setTheme] = useState<Theme>('nature');
  const [level, setLevel] = useState<number | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [open, setOpen] = useState<number[]>([]);
  const [found, setFound] = useState<Set<number>>(new Set());
  const [attempts, setAttempts] = useState(0);
  const [peeking, setPeeking] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const busy = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const cfg = level ? LEVELS[level - 1]! : null;

  function start(n: number) {
    game.touch();
    const c = LEVELS[n - 1]!;
    const faces = shuffle(THEMES[theme].map((_, i) => i)).slice(0, c.pairs);
    setCards(shuffle([...faces, ...faces]).map((face, id) => ({ id, face })));
    setOpen([]);
    setFound(new Set());
    setAttempts(0);
    setDone(null);
    setLevel(n);
    busy.current = false;
    clearTimeout(timer.current);
    if (c.peek) {
      setPeeking(true);
      timer.current = setTimeout(() => setPeeking(false), 2500);
    } else setPeeking(false);
  }

  function flip(i: number) {
    if (busy.current || peeking || open.includes(i) || found.has(cards[i]!.face)) return;
    game.touch();
    sound.play('flip');
    const now = [...open, i];
    setOpen(now);
    if (now.length < 2) return;
    const tries = attempts + 1;
    setAttempts(tries);
    const [a, b] = now.map((k) => cards[k]!);
    if (a!.face === b!.face) {
      const f = new Set(found).add(a!.face);
      setFound(f);
      setOpen([]);
      sound.play('good');
      if (f.size === cfg!.pairs) {
        const pairs = cfg!.pairs;
        const stars = tries <= Math.ceil(pairs * 1.5) ? 3 : tries <= pairs * 2.5 ? 2 : 1;
        timer.current = setTimeout(() => {
          sound.play('win');
          setDone(stars);
          void game.save(String(level), stars, Math.max(0, 100 - (tries - pairs) * 5));
        }, 500);
      }
    } else {
      busy.current = true;
      timer.current = setTimeout(() => {
        setOpen([]);
        busy.current = false;
      }, 900);
    }
  }

  const header = (
    <GameHeader
      title={title}
      lang={lang}
      t={t}
      right={<SoundToggle t={t} on={sound.on} toggle={sound.toggle} />}
    />
  );

  if (!level || !cfg)
    return (
      <div className="space-y-6">
        {header}
        <section aria-labelledby="theme" className="space-y-3">
          <h2 id="theme" className="font-play text-2xl font-bold text-plum-700">
            {m.theme}
          </h2>
          <div role="radiogroup" aria-labelledby="theme" className="flex flex-wrap gap-3">
            {(Object.keys(THEMES) as Theme[]).map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={theme === k}
                onClick={() => setTheme(k)}
                className={cn(
                  'flex min-h-14 items-center gap-3 rounded-2xl px-4 font-semibold ring-1 transition',
                  theme === k
                    ? 'bg-plum-600 text-white ring-plum-600'
                    : 'bg-white text-plum-700 ring-line hover:ring-plum-300',
                )}
              >
                <ActorIcon a={THEME_ICON[k]} className="size-9 rounded-xl bg-white p-1" />
                {m.themes[k]}
              </button>
            ))}
          </div>
        </section>
        <LevelMap
          t={t}
          count={count}
          starsOf={game.starsOf}
          unlocked={game.unlocked(count)}
          onPick={start}
        />
      </div>
    );

  if (done !== null)
    return (
      <div className="space-y-6">
        {header}
        <LevelDone
          t={t}
          stars={done}
          detail={fill(m.attempts, { n: attempts })}
          onNext={level < count ? () => start(level + 1) : undefined}
          onReplay={() => start(level)}
          onLevels={() => setLevel(null)}
          saveFailed={game.saveFailed}
        />
      </div>
    );

  const faces = THEMES[theme];
  return (
    <div className="space-y-5">
      {header}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-4 font-semibold ring-1 ring-line">
        <span>{fill(t.level, { n: level })}</span>
        <span aria-live="polite">{fill(m.pairs, { found: found.size, total: cfg.pairs })}</span>
        <span>{fill(m.attempts, { n: attempts })}</span>
      </div>
      {peeking ? <p className="text-center text-lg font-semibold text-plum-700">{m.peek}</p> : null}
      <ul
        className="mx-auto grid max-w-3xl gap-3"
        style={{ gridTemplateColumns: `repeat(${cfg.cols}, minmax(0, 1fr))` }}
      >
        {cards.map((c, i) => {
          const shown = peeking || open.includes(i) || found.has(c.face);
          return (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => flip(i)}
                aria-label={`${fill(m.card, { n: i + 1 })}: ${shown ? ('a' in faces[c.face]! ? (faces[c.face] as { a: string }).a : '') : m.hidden}`}
                aria-pressed={shown}
                className={cn(
                  'grid aspect-square w-full place-items-center rounded-3xl text-4xl ring-1 transition duration-300 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/40',
                  shown
                    ? 'bg-white ring-line'
                    : 'bg-gradient-to-br from-plum-500 to-violet-800 ring-plum-600 hover:scale-[1.03]',
                  found.has(c.face) && 'bg-success-bg ring-success',
                )}
              >
                {shown ? (
                  <FaceView f={faces[c.face]!} />
                ) : (
                  <span aria-hidden="true" className="font-play text-white/80">
                    ?
                  </span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
