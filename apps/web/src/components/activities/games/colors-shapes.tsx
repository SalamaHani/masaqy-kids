'use client';

import { useMemo, useState } from 'react';
import { LEVEL_COUNTS, type ActivityResultView, type SceneActor } from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import type { Locale } from '@/lib/i18n';
import { ActorIcon } from '../scene';
import { StudioShape } from '../stickers';
import {
  Feedback,
  fill,
  GameHeader,
  LevelDone,
  LevelMap,
  ListenButton,
  pick,
  shuffle,
  SoundToggle,
  useGame,
  useSound,
  type Bi,
  type GamesT,
} from './game-kit';

type ShapeK = 'rect' | 'circle' | 'triangle' | 'star' | 'heart';
type ColourK = 'red' | 'blue' | 'yellow' | 'green' | 'orange' | 'purple';
interface Item {
  shape: ShapeK;
  colour: ColourK;
  size: number;
}

const COLOURS: Record<ColourK, { hex: string; m: Bi; f: Bi; pl: Bi }> = {
  red: {
    hex: '#e53935',
    m: { ar: 'أحمر', en: 'red' },
    f: { ar: 'حمراء', en: 'red' },
    pl: { ar: 'الحمراء', en: 'red' },
  },
  blue: {
    hex: '#1e88e5',
    m: { ar: 'أزرق', en: 'blue' },
    f: { ar: 'زرقاء', en: 'blue' },
    pl: { ar: 'الزرقاء', en: 'blue' },
  },
  yellow: {
    hex: '#fdd835',
    m: { ar: 'أصفر', en: 'yellow' },
    f: { ar: 'صفراء', en: 'yellow' },
    pl: { ar: 'الصفراء', en: 'yellow' },
  },
  green: {
    hex: '#43a047',
    m: { ar: 'أخضر', en: 'green' },
    f: { ar: 'خضراء', en: 'green' },
    pl: { ar: 'الخضراء', en: 'green' },
  },
  orange: {
    hex: '#fb8c00',
    m: { ar: 'برتقالي', en: 'orange' },
    f: { ar: 'برتقالية', en: 'orange' },
    pl: { ar: 'البرتقالية', en: 'orange' },
  },
  purple: {
    hex: '#8e24aa',
    m: { ar: 'بنفسجي', en: 'purple' },
    f: { ar: 'بنفسجية', en: 'purple' },
    pl: { ar: 'البنفسجية', en: 'purple' },
  },
};
/** name, plural, and whether the Arabic noun is feminine (for the colour adjective) */
const SHAPES: Record<ShapeK, { one: Bi; many: Bi; fem: boolean }> = {
  rect: { one: { ar: 'مربع', en: 'square' }, many: { ar: 'المربعات', en: 'squares' }, fem: false },
  circle: { one: { ar: 'دائرة', en: 'circle' }, many: { ar: 'الدوائر', en: 'circles' }, fem: true },
  triangle: {
    one: { ar: 'مثلث', en: 'triangle' },
    many: { ar: 'المثلثات', en: 'triangles' },
    fem: false,
  },
  star: { one: { ar: 'نجمة', en: 'star' }, many: { ar: 'النجوم', en: 'stars' }, fem: true },
  heart: { one: { ar: 'قلب', en: 'heart' }, many: { ar: 'القلوب', en: 'hearts' }, fem: false },
};
const PICTURES: { a: SceneActor; name: Bi; shape: ShapeK }[] = [
  { a: 'sun', name: { ar: 'الشمس', en: 'the sun' }, shape: 'circle' },
  { a: 'planet', name: { ar: 'الكوكب', en: 'the planet' }, shape: 'circle' },
  { a: 'star', name: { ar: 'النجمة في السماء', en: 'the star in the sky' }, shape: 'star' },
  { a: 'heart', name: { ar: 'القلب', en: 'the heart' }, shape: 'heart' },
  { a: 'house', name: { ar: 'سقف البيت', en: 'the roof of the house' }, shape: 'triangle' },
];

const ALL_S = Object.keys(SHAPES) as ShapeK[];
const ALL_C = Object.keys(COLOURS) as ColourK[];

type Task =
  | { kind: 'pick'; prompt: Bi; items: Item[]; ok: (i: Item) => boolean }
  | { kind: 'match'; prompt: Bi; items: Item[]; slots: number[] }
  | {
      kind: 'sort';
      prompt: Bi;
      items: Item[];
      bins: { label: Bi; colour?: string; ok: (i: Item) => boolean }[];
    }
  | { kind: 'order'; prompt: Bi; items: Item[] }
  | { kind: 'picture'; prompt: Bi; actor: SceneActor; answer: ShapeK; options: ShapeK[] };

const item = (shape: ShapeK, colour: ColourK, size = 70): Item => ({ shape, colour, size });
const label = (i: Item, lang: Locale) =>
  lang === 'ar'
    ? `${SHAPES[i.shape].one.ar} ${SHAPES[i.shape].fem ? COLOURS[i.colour].f.ar : COLOURS[i.colour].m.ar}`
    : `${COLOURS[i.colour].m.en} ${SHAPES[i.shape].one.en}`;

// ---------- task makers ----------

function pickByColour(n: number, colours: number): Task {
  const cs = shuffle(ALL_C).slice(0, colours);
  const target = cs[0]!;
  const items = shuffle([
    ...Array.from({ length: 2 + Math.floor(Math.random() * 2) }, () => item(pick(ALL_S), target)),
    ...Array.from({ length: n }, () => item(pick(ALL_S), pick(cs.slice(1)))),
  ]).slice(0, Math.max(n, 5));
  if (!items.some((i) => i.colour === target)) items[0] = item(pick(ALL_S), target);
  const c = COLOURS[target];
  return {
    kind: 'pick',
    prompt: { ar: `اضغط على كل الأشكال ${c.pl.ar}`, en: `Tap all the ${c.pl.en} shapes` },
    items,
    ok: (i) => i.colour === target,
  };
}

function pickByShape(n: number): Task {
  const target = pick(ALL_S);
  const others = ALL_S.filter((s) => s !== target);
  const items = shuffle([
    item(target, pick(ALL_C)),
    item(target, pick(ALL_C)),
    ...Array.from({ length: n - 2 }, () =>
      item(Math.random() < 0.25 ? target : pick(others), pick(ALL_C)),
    ),
  ]);
  return {
    kind: 'pick',
    prompt: {
      ar: `اضغط على كل ${SHAPES[target].many.ar}`,
      en: `Tap all the ${SHAPES[target].many.en}`,
    },
    items,
    ok: (i) => i.shape === target,
  };
}

function pickByBoth(n: number): Task {
  const s = pick(ALL_S);
  const c = pick(ALL_C);
  const items = shuffle([
    item(s, c),
    item(s, c),
    item(s, pick(ALL_C.filter((x) => x !== c))),
    item(pick(ALL_S.filter((x) => x !== s)), c),
    ...Array.from({ length: n - 4 }, () => item(pick(ALL_S), pick(ALL_C))),
  ]);
  return {
    kind: 'pick',
    prompt: {
      ar: `اضغط على كل ${SHAPES[s].many.ar} ${COLOURS[c].pl.ar}`,
      en: `Tap all the ${COLOURS[c].m.en} ${SHAPES[s].many.en}`,
    },
    items,
    ok: (i) => i.shape === s && i.colour === c,
  };
}

function match(n: number): Task {
  const items = shuffle(ALL_S)
    .slice(0, n)
    .map((s) => item(s, pick(ALL_C)));
  return {
    kind: 'match',
    prompt: {
      ar: 'ضع كل شكل على ظلّه: اضغط على الشكل ثم على ظلّه',
      en: 'Put each shape on its shadow: tap a shape, then its shadow',
    },
    items,
    slots: shuffle(items.map((_, i) => i)),
  };
}

function sortByColour(bins: number, n: number): Task {
  const cs = shuffle(ALL_C).slice(0, bins);
  const items = shuffle(Array.from({ length: n }, (_, i) => item(pick(ALL_S), cs[i % bins]!)));
  return {
    kind: 'sort',
    prompt: { ar: 'ضع كل شكل في سلة لونه', en: 'Put each shape in the basket of its colour' },
    items,
    bins: cs.map((c) => ({
      label: COLOURS[c].m,
      colour: COLOURS[c].hex,
      ok: (i: Item) => i.colour === c,
    })),
  };
}

function sortBySize(n: number): Task {
  const items = shuffle(
    Array.from({ length: n }, (_, i) => item(pick(ALL_S), pick(ALL_C), i % 2 ? 85 : 40)),
  );
  return {
    kind: 'sort',
    prompt: {
      ar: 'ضع الأشكال الكبيرة في سلة والأشكال الصغيرة في السلة الأخرى',
      en: 'Put the big shapes in one basket and the small shapes in the other',
    },
    items,
    bins: [
      { label: { ar: 'كبير', en: 'Big' }, ok: (i: Item) => i.size > 60 },
      { label: { ar: 'صغير', en: 'Small' }, ok: (i: Item) => i.size <= 60 },
    ],
  };
}

function order(n: number): Task {
  const s = pick(ALL_S);
  const c = pick(ALL_C);
  const sizes = Array.from({ length: n }, (_, i) => Math.round(28 + (i * 60) / (n - 1)));
  return {
    kind: 'order',
    prompt: {
      ar: 'اضغط على الأشكال بالترتيب من الأصغر إلى الأكبر',
      en: 'Tap the shapes in order, from smallest to biggest',
    },
    items: shuffle(sizes.map((size) => item(s, c, size))),
  };
}

function picture(): Task {
  const p = pick(PICTURES);
  return {
    kind: 'picture',
    prompt: { ar: `ما شكل ${p.name.ar}؟`, en: `What shape is ${p.name.en}?` },
    actor: p.a,
    answer: p.shape,
    options: shuffle([p.shape, ...shuffle(ALL_S.filter((s) => s !== p.shape)).slice(0, 2)]),
  };
}

/** Each level starts simple and grows (§5.3: from simple tasks to harder ones). */
const LEVELS: (() => Task[])[] = [
  () => [pickByColour(4, 2), pickByColour(5, 2), pickByColour(5, 3)],
  () => [pickByShape(5), pickByShape(6), picture(), pickByShape(6)],
  () => [match(3), pickByBoth(6), match(3), picture()],
  () => [sortByColour(2, 6), order(3), pickByBoth(7), sortByColour(2, 6)],
  () => [sortBySize(6), order(4), picture(), sortByColour(3, 6)],
  () => [pickByBoth(9), match(4), order(5), sortByColour(3, 9), picture()],
];

function ShapeSvg({ i, className }: { i: Item; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false">
      <StudioShape
        item={{ k: 'shape', shape: i.shape, x: 50, y: 50, s: i.size, c: COLOURS[i.colour].hex }}
      />
    </svg>
  );
}

const tile =
  'relative grid place-items-center rounded-3xl bg-white ring-1 ring-line transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/40';

// ---------- the game ----------

export function ColorsShapesGame({
  t,
  lang,
  title,
  progress,
}: {
  t: GamesT;
  lang: Locale;
  title: string;
  progress: ActivityResultView[];
}) {
  const count = LEVEL_COUNTS['colors-shapes']!;
  const game = useGame('colors-shapes', progress);
  const sound = useSound();
  const [level, setLevel] = useState<number | null>(null);
  const [round, setRound] = useState(0);
  // a new round makes new tasks for the same level
  const tasks = useMemo(() => (level && round > 0 ? LEVELS[level - 1]!() : []), [level, round]);
  const [ti, setTi] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [done, setDone] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  // per task
  const [hit, setHit] = useState<Set<number>>(new Set());
  const [sel, setSel] = useState<number | null>(null);
  const [placed, setPlaced] = useState<Record<number, number>>({});
  const task = tasks[ti];

  function start(n: number) {
    game.touch();
    setLevel(n);
    setRound((r) => r + 1);
    setTi(0);
    setMistakes(0);
    setDone(null);
    resetTask();
  }
  function resetTask() {
    setHit(new Set());
    setSel(null);
    setPlaced({});
    setMsg(null);
  }
  function good() {
    sound.play('good');
    setMsg({ ok: true, text: pick(t.praise) });
  }
  function bad() {
    sound.play('bad');
    setMistakes((m) => m + 1);
    setMsg({ ok: false, text: pick(t.retry) });
  }
  function next() {
    if (ti + 1 < tasks.length) {
      setTi(ti + 1);
      resetTask();
      setMsg({ ok: true, text: pick(t.praise) });
      return;
    }
    const stars = mistakes <= 1 ? 3 : mistakes <= 4 ? 2 : 1;
    sound.play('win');
    setDone(stars);
    void game.save(String(level), stars, Math.max(0, 100 - mistakes * 10));
  }

  function tapItem(i: number) {
    if (!task) return;
    game.touch();
    if (task.kind === 'pick') {
      if (hit.has(i)) return;
      if (!task.ok(task.items[i]!)) return bad();
      const h = new Set(hit).add(i);
      setHit(h);
      good();
      if (task.items.every((it, j) => !task.ok(it) || h.has(j))) setTimeout(next, 600);
    } else if (task.kind === 'order') {
      const sorted = [...task.items]
        .map((it, j) => ({ it, j }))
        .sort((a, b) => a.it.size - b.it.size);
      const want = sorted[hit.size]!.j;
      if (hit.has(i)) return;
      if (i !== want) return bad();
      const h = new Set(hit).add(i);
      setHit(h);
      good();
      if (h.size === task.items.length) setTimeout(next, 600);
    } else if (placed[i] === undefined) {
      setSel(sel === i ? null : i);
    }
  }

  function tapTarget(target: number) {
    if (!task || sel === null || (task.kind !== 'match' && task.kind !== 'sort')) return;
    const it = task.items[sel]!;
    const ok =
      task.kind === 'match'
        ? target === sel
        : task.bins[target]!.ok(it);
    if (!ok) return bad();
    const p = { ...placed, [sel]: target };
    setPlaced(p);
    setSel(null);
    good();
    if (Object.keys(p).length === task.items.length) setTimeout(next, 600);
  }

  function answer(s: ShapeK) {
    if (task?.kind !== 'picture') return;
    game.touch();
    if (s !== task.answer) return bad();
    good();
    setTimeout(next, 600);
  }

  const header = (
    <GameHeader
      title={title}
      lang={lang}
      t={t}
      right={<SoundToggle t={t} on={sound.on} toggle={sound.toggle} />}
    />
  );

  if (!level || !task)
    return (
      <div className="space-y-6">
        {header}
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
          detail={fill(t.mistakes, { n: mistakes })}
          onNext={level < count ? () => start(level + 1) : undefined}
          onReplay={() => start(level)}
          onLevels={() => setLevel(null)}
          saveFailed={game.saveFailed}
        />
      </div>
    );

  const prompt = task.prompt[lang];
  return (
    <div className="space-y-5">
      {header}
      <div className="flex flex-wrap items-center justify-between gap-3 text-ink-soft">
        <span className="font-semibold">
          {fill(t.level, { n: level })} · {fill(t.task, { n: ti + 1, total: tasks.length })}
        </span>
        <span>{fill(t.mistakes, { n: mistakes })}</span>
      </div>
      <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-white p-5 ring-1 ring-line">
        <h2 className="flex-1 font-play text-2xl font-bold text-ink">{prompt}</h2>
        <ListenButton t={t} text={prompt} lang={lang} />
      </div>

      {task.kind === 'picture' ? (
        <div className="space-y-5">
          <ActorIcon
            a={task.actor}
            className="mx-auto size-40 rounded-3xl bg-white p-4 ring-1 ring-line"
          />
          <div className="flex flex-wrap justify-center gap-4">
            {task.options.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => answer(s)}
                className={cn(tile, 'size-28 sm:size-32')}
                aria-label={SHAPES[s].one[lang]}
              >
                <ShapeSvg i={item(s, 'purple')} className="size-20" />
              </button>
            ))}
          </div>
        </div>
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5">
          {task.items.map((it, i) => {
            const isDone = hit.has(i) || placed[i] !== undefined;
            return (
              <li key={`${round}-${ti}-${i}`}>
                <button
                  type="button"
                  onClick={() => tapItem(i)}
                  aria-pressed={sel === i || hit.has(i)}
                  aria-label={label(it, lang)}
                  disabled={placed[i] !== undefined}
                  className={cn(
                    tile,
                    'aspect-square w-full',
                    sel === i && 'ring-4 ring-blue-600',
                    isDone && 'bg-success-bg ring-success',
                    placed[i] !== undefined && 'opacity-40',
                  )}
                >
                  <ShapeSvg i={it} className="size-4/5" />
                  {hit.has(i) && task.kind === 'order' ? (
                    <span className="absolute end-2 top-2 grid size-7 place-items-center rounded-full bg-success text-sm font-bold text-white">
                      {[...hit].indexOf(i) + 1}
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {task.kind === 'match' ? (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
          {task.slots.map((s) => {
            const filled = Object.entries(placed).find(([, to]) => to === s);
            const it = task.items[s]!;
            return (
              <li key={s}>
                <button
                  type="button"
                  onClick={() => tapTarget(s)}
                  aria-label={`${SHAPES[it.shape].one[lang]} ?`}
                  className={cn(
                    tile,
                    'aspect-square w-full border-2 border-dashed border-line bg-lilac-50',
                    sel !== null && 'ring-2 ring-plum-400',
                  )}
                >
                  <svg viewBox="0 0 100 100" className="size-4/5" aria-hidden="true">
                    <StudioShape
                      item={{
                        k: 'shape',
                        shape: it.shape,
                        x: 50,
                        y: 50,
                        s: it.size,
                        c: filled ? COLOURS[it.colour].hex : '#9e9e9e',
                      }}
                    />
                  </svg>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {task.kind === 'sort' ? (
        <ul className={cn('grid gap-3', task.bins.length === 3 ? 'grid-cols-3' : 'grid-cols-2')}>
          {task.bins.map((b, bi) => {
            const inside = task.items.filter((_, i) => placed[i] === bi);
            return (
              <li key={bi}>
                <button
                  type="button"
                  onClick={() => tapTarget(bi)}
                  className={cn(
                    tile,
                    'min-h-36 w-full content-start gap-2 border-4 p-3',
                    sel !== null && 'ring-2 ring-plum-400',
                  )}
                  style={{ borderColor: b.colour ?? '#7e57c2' }}
                >
                  <span
                    className="font-play text-xl font-bold"
                    style={{ color: b.colour && b.colour !== '#fdd835' ? b.colour : undefined }}
                  >
                    {b.label[lang]}
                  </span>
                  <span className="flex flex-wrap justify-center gap-1">
                    {inside.map((it, k) => (
                      <ShapeSvg
                        key={k}
                        i={{ ...it, size: Math.min(it.size, 70) }}
                        className="size-10"
                      />
                    ))}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <Feedback msg={msg} />
    </div>
  );
}
