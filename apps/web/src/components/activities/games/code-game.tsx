'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Minus,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  Undo2,
} from 'lucide-react';
import { LEVEL_COUNTS, type ActivityResultView } from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import { ACTORS } from '../scene';
import {
  count,
  find,
  limits,
  MAZE_LEVELS,
  ROBOT_LEVELS,
  run,
  startState,
  starsFor,
  type Cmd,
  type Op,
  type Outcome,
  type RunResult,
  type State,
} from './code-engine';
import {
  fill,
  GameHeader,
  LevelDone,
  LevelMap,
  SoundToggle,
  useGame,
  useSound,
  type GamesT,
} from './game-kit';

type CodeT = Dictionary['kids']['code'];
const CELL = 60;
const STEP_MS = 450;
const ROT: Record<State['d'], number> = { N: -90, E: 0, S: 90, W: 180 };

// ---------- program editing (a list of commands; repeat blocks hold their own list) ----------

function listAt(prog: Cmd[], path: number[]): Cmd[] {
  let list = prog;
  for (const i of path) list = (list[i] as Extract<Cmd, { op: 'repeat' }>).body;
  return list;
}
const startsWith = (a: number[], b: number[]) => b.every((v, i) => a[i] === v);

function OpIcon({ op, className }: { op: Op; className?: string }) {
  const Icon = op === 'F' ? ArrowUp : op === 'L' ? ArrowLeft : ArrowRight;
  return <Icon aria-hidden="true" className={className} />;
}

// ---------- the board ----------

function Board({
  level,
  state,
  c,
  done,
}: {
  level: (typeof MAZE_LEVELS)[number];
  state: State;
  c: CodeT;
  done: boolean;
}) {
  const h = level.grid.length;
  const w = Math.max(...level.grid.map((r) => r.length));
  const [goal] = find(level.grid, 'G');
  const describe = `${state.x + 1},${state.y + 1}`;
  return (
    <svg
      viewBox={`0 0 ${w * CELL} ${h * CELL}`}
      className="mx-auto block max-h-[55vh] w-full rounded-3xl bg-white ring-1 ring-line"
      role="img"
      aria-label={`${fill(c.board, { robot: describe, goal: `${goal![0] + 1},${goal![1] + 1}` })} · ${c.facing[state.d]}`}
    >
      {level.grid.flatMap((row, y) =>
        Array.from({ length: w }, (_, x) => {
          const ch = row[x] ?? ' ';
          const px = x * CELL;
          const py = y * CELL;
          const key = `${x},${y}`;
          if (ch === '#')
            return <rect key={key} x={px} y={py} width={CELL} height={CELL} fill="#4a3b6b" />;
          if (ch === ' ') return null;
          return (
            <g key={key}>
              <rect
                x={px + 1}
                y={py + 1}
                width={CELL - 2}
                height={CELL - 2}
                rx="8"
                fill="#f3effa"
              />
              {ch === 'X' ? (
                <g>
                  <rect
                    x={px + 10}
                    y={py + 10}
                    width={CELL - 20}
                    height={CELL - 20}
                    rx="4"
                    fill="#c58b4e"
                    stroke="#7a5230"
                    strokeWidth="3"
                  />
                  <path
                    d={`M${px + 10} ${py + 10} L${px + CELL - 10} ${py + CELL - 10} M${px + CELL - 10} ${py + 10} L${px + 10} ${py + CELL - 10}`}
                    stroke="#7a5230"
                    strokeWidth="3"
                  />
                </g>
              ) : null}
              {ch === 'B' && !state.got.includes(key) ? (
                <g>
                  <rect
                    x={px + 20}
                    y={py + 14}
                    width="20"
                    height="34"
                    rx="4"
                    fill="#43a047"
                    stroke="#2b2238"
                    strokeWidth="2.5"
                  />
                  <rect x={px + 26} y={py + 9} width="8" height="6" rx="1" fill="#2b2238" />
                  <path
                    d={`M${px + 32} ${py + 20} L${px + 25} ${py + 33} L${px + 31} ${py + 33} L${px + 28} ${py + 43} L${px + 36} ${py + 29} L${px + 30} ${py + 29}Z`}
                    fill="#fff176"
                  />
                </g>
              ) : null}
              {ch === 'G' ? (
                <g>
                  <path
                    d={`M${px + 18} ${py + 50} L${px + 18} ${py + 10}`}
                    stroke="#2b2238"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <path
                    d={`M${px + 20} ${py + 11} L${px + 46} ${py + 19} L${px + 20} ${py + 28}Z`}
                    fill={done ? '#43a047' : '#e53935'}
                    stroke="#2b2238"
                    strokeWidth="2.5"
                  />
                </g>
              ) : null}
            </g>
          );
        }),
      )}
      {/* the robot glides from cell to cell; the arrow shows where it faces */}
      <g
        style={{
          transform: `translate(${state.x * CELL}px, ${state.y * CELL}px)`,
          transition: `transform ${STEP_MS - 80}ms ease-in-out`,
        }}
      >
        <g transform={`translate(8 8) scale(${(CELL - 16) / 100})`}>{ACTORS.robot}</g>
        <g
          style={{
            transform: `rotate(${ROT[state.d]}deg)`,
            transformOrigin: `${CELL / 2}px ${CELL / 2}px`,
            transition: `transform ${STEP_MS - 120}ms`,
          }}
        >
          <path
            d={`M${CELL - 4} ${CELL / 2} L${CELL - 14} ${CELL / 2 - 7} L${CELL - 14} ${CELL / 2 + 7}Z`}
            fill="#fb8c00"
            stroke="#2b2238"
            strokeWidth="2"
          />
        </g>
      </g>
    </svg>
  );
}

// ---------- the game ----------

/** Maze Coding (§5.5) and Virtual Robotics (§5.7): build a program of commands, run it, watch, fix. */
export function CodeGame({
  variant,
  t,
  c,
  lang,
  title,
  progress,
}: {
  variant: 'maze' | 'robotics';
  t: GamesT;
  c: CodeT;
  lang: Locale;
  title: string;
  progress: ActivityResultView[];
}) {
  const slug = variant === 'maze' ? 'maze-coding' : 'virtual-robotics';
  const levels = variant === 'maze' ? MAZE_LEVELS : ROBOT_LEVELS;
  const total = LEVEL_COUNTS[slug]!;
  const game = useGame(slug, progress);
  const sound = useSound();
  const [n, setN] = useState<number | null>(null);
  const [prog, setProg] = useState<Cmd[]>([]);
  const [open, setOpen] = useState<number[]>([]);
  const [result, setResult] = useState<RunResult | null>(null);
  const [stepI, setStepI] = useState(0);
  const [finished, setFinished] = useState<Outcome | null>(null);
  const [done, setDone] = useState<number | null>(null);
  const [runs, setRuns] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const level = n ? levels[n - 1]! : null;
  const lim = useMemo(() => (level ? limits(level) : { par: 0, max: 0 }), [level]);
  const used = count(prog);
  const running = !!result && finished === null;
  const state = level
    ? result && stepI > 0
      ? result.steps[stepI - 1]!.state
      : startState(level)
    : null;
  const current = result && stepI > 0 ? result.steps[stepI - 1]!.at : null;

  function start(k: number) {
    game.touch();
    clearTimeout(timer.current);
    setN(k);
    setProg([]);
    setOpen([]);
    setResult(null);
    setStepI(0);
    setFinished(null);
    setDone(null);
    setRuns(0);
  }
  function reset() {
    clearTimeout(timer.current);
    setResult(null);
    setStepI(0);
    setFinished(null);
  }
  function edit(fn: (p: Cmd[]) => void) {
    game.touch();
    reset();
    setProg((p) => {
      const copy = structuredClone(p);
      fn(copy);
      return copy;
    });
  }
  function add(cmd: Cmd) {
    if (used + (cmd.op === 'repeat' ? 2 : 1) > lim.max) return;
    const at = open;
    edit((p) => listAt(p, at).push(cmd));
    if (cmd.op === 'repeat') setOpen([...at, listAt(prog, at).length]);
  }
  function remove(path: number[]) {
    edit((p) => listAt(p, path.slice(0, -1)).splice(path.at(-1)!, 1));
    if (startsWith(open, path) || (open.length && path.length <= open.length)) setOpen([]);
  }
  function undo() {
    const list = listAt(prog, open);
    if (list.length) return remove([...open, list.length - 1]);
    if (open.length) {
      const o = open;
      setOpen(o.slice(0, -1));
      edit((p) => listAt(p, o.slice(0, -1)).splice(o.at(-1)!, 1));
    }
  }
  function setTimes(path: number[], delta: number) {
    edit((p) => {
      const b = listAt(p, path.slice(0, -1))[path.at(-1)!] as Extract<Cmd, { op: 'repeat' }>;
      b.n = Math.min(9, Math.max(2, b.n + delta));
    });
  }

  function go() {
    if (!level || !prog.length || open.length) return;
    game.touch();
    const r = run(level, prog);
    setRuns((x) => x + 1);
    setResult(r);
    setFinished(null);
    setStepI(0);
    const tick = (i: number) => {
      if (i > r.steps.length) {
        setFinished(r.outcome);
        if (r.outcome === 'success') {
          sound.play('win');
          const stars = starsFor(level, used);
          timer.current = setTimeout(() => {
            setDone(stars);
            void game.save(String(n), stars, Math.max(0, 100 - (used - lim.par) * 5 - runs * 2));
          }, 900);
        } else sound.play('bad');
        return;
      }
      setStepI(i);
      if (i > 0) sound.play(r.steps[i - 1]!.op === 'F' ? 440 : 330);
      timer.current = setTimeout(() => tick(i + 1), STEP_MS);
    };
    tick(0);
  }

  const header = (
    <GameHeader
      title={title}
      lang={lang}
      t={t}
      right={<SoundToggle t={t} on={sound.on} toggle={sound.toggle} />}
    />
  );

  if (!level || !state)
    return (
      <div className="space-y-6">
        {header}
        <LevelMap
          t={t}
          count={total}
          starsOf={game.starsOf}
          unlocked={game.unlocked(total)}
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
          detail={fill(c.used, { n: used, max: lim.max })}
          onNext={n! < total ? () => start(n! + 1) : undefined}
          onReplay={() => start(n!)}
          onLevels={() => setN(null)}
          saveFailed={game.saveFailed}
        />
      </div>
    );

  const hint =
    finished && finished !== 'success'
      ? c.hints[finished === 'missed' && !find(level.grid, 'B').length ? 'short' : finished]
      : finished === 'success'
        ? c.hints.success
        : open.length
          ? c.hints.openRepeat
          : null;
  const full = used >= lim.max;
  const label = (op: Op) => (op === 'F' ? c.forward : op === 'L' ? c.left : c.right);

  const renderList = (list: Cmd[], at: number[]): React.ReactNode =>
    list.map((cmd, i) => {
      const path = [...at, i];
      const active = current && startsWith(current, path) && current.length === path.length;
      if (cmd.op === 'repeat') {
        const isOpen = open.length === path.length && startsWith(open, path);
        return (
          <li
            key={i}
            className={cn(
              'flex flex-wrap items-center gap-1.5 rounded-2xl border-2 p-2',
              isOpen ? 'border-plum-500 bg-lilac-50' : 'border-sun-400 bg-sun-50',
            )}
          >
            <button
              type="button"
              onClick={() => remove(path)}
              disabled={running}
              aria-label={`${fill(c.remove, { n: i + 1 })}: ${c.repeat}`}
              className="inline-flex items-center gap-1 rounded-xl bg-sun-400 px-2 py-1 font-bold text-ink"
            >
              <Repeat aria-hidden="true" className="size-4" />
            </button>
            <span
              className="inline-flex items-center gap-1"
              role="group"
              aria-label={c.repeatCount}
            >
              <button
                type="button"
                onClick={() => setTimes(path, -1)}
                disabled={running || cmd.n <= 2}
                aria-label="−"
                className="grid size-7 place-items-center rounded-lg bg-white ring-1 ring-line"
              >
                <Minus aria-hidden="true" className="size-3.5" />
              </button>
              <span className="min-w-8 text-center font-bold">{fill(c.times, { n: cmd.n })}</span>
              <button
                type="button"
                onClick={() => setTimes(path, 1)}
                disabled={running || cmd.n >= 9}
                aria-label="+"
                className="grid size-7 place-items-center rounded-lg bg-white ring-1 ring-line"
              >
                <Plus aria-hidden="true" className="size-3.5" />
              </button>
            </span>
            <ol className="flex flex-wrap gap-1.5">{renderList(cmd.body, path)}</ol>
          </li>
        );
      }
      return (
        <li key={i}>
          <button
            type="button"
            onClick={() => remove(path)}
            disabled={running}
            aria-label={`${fill(c.remove, { n: i + 1 })}: ${label(cmd.op)}`}
            title={label(cmd.op)}
            className={cn(
              'grid size-11 place-items-center rounded-xl text-white shadow-sm transition',
              cmd.op === 'F' ? 'bg-blue-600' : 'bg-plum-600',
              active && 'scale-110 ring-4 ring-sun-400',
            )}
          >
            <OpIcon op={cmd.op} className="size-6" />
          </button>
        </li>
      );
    });

  const palette: { cmd: Cmd; text: string; icon: React.ReactNode; cls: string }[] = [
    {
      cmd: { op: 'F' },
      text: c.forward,
      icon: <ArrowUp aria-hidden="true" className="size-6" />,
      cls: 'bg-blue-600 hover:bg-blue-700',
    },
    {
      cmd: { op: 'L' },
      text: c.left,
      icon: <ArrowLeft aria-hidden="true" className="size-6" />,
      cls: 'bg-plum-600 hover:bg-plum-700',
    },
    {
      cmd: { op: 'R' },
      text: c.right,
      icon: <ArrowRight aria-hidden="true" className="size-6" />,
      cls: 'bg-plum-600 hover:bg-plum-700',
    },
  ];

  return (
    <div className="space-y-5">
      {header}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-white p-4 ring-1 ring-line">
        <p className="font-semibold">
          {fill(t.level, { n: n! })} · {variant === 'maze' ? c.goalMaze : c.goalLab}
        </p>
        <p className={cn('font-semibold', full ? 'text-sun-700' : 'text-ink-soft')}>
          {fill(c.used, { n: used, max: lim.max })}
        </p>
      </div>
      {level.tip && !runs ? (
        <p className="rounded-2xl bg-sun-50 p-3 text-center font-semibold text-sun-800">
          {level.tip[lang]}
        </p>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-3">
          <Board level={level} state={state} c={c} done={finished === 'success'} />
          <p
            role="status"
            aria-live="polite"
            className={cn(
              'min-h-7 text-center text-lg font-bold',
              finished === 'success' ? 'text-success' : 'text-sun-700',
            )}
          >
            {hint}
          </p>
        </div>

        <div className="space-y-4">
          <section aria-labelledby="cmds" className="space-y-2">
            <h2 id="cmds" className="font-play text-xl font-bold text-plum-700">
              {c.commands}
            </h2>
            <div className="flex flex-wrap gap-2">
              {palette.map((p) => (
                <button
                  key={p.cmd.op}
                  type="button"
                  onClick={() => add(p.cmd)}
                  disabled={running || full}
                  className={cn(
                    'inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 font-bold text-white shadow disabled:opacity-50',
                    p.cls,
                  )}
                >
                  {p.icon}
                  {p.text}
                </button>
              ))}
              {variant === 'robotics' ? (
                <>
                  <button
                    type="button"
                    onClick={() => add({ op: 'repeat', n: 2, body: [] })}
                    disabled={running || used + 2 > lim.max || open.length >= 2}
                    className="inline-flex min-h-12 items-center gap-2 rounded-2xl bg-sun-400 px-4 font-bold text-ink shadow disabled:opacity-50"
                  >
                    <Repeat aria-hidden="true" className="size-5" />
                    {c.repeat}
                  </button>
                  {open.length ? (
                    <button
                      type="button"
                      onClick={() => setOpen(open.slice(0, -1))}
                      disabled={running}
                      className="inline-flex min-h-12 items-center rounded-2xl bg-white px-4 font-bold text-ink ring-2 ring-sun-400"
                    >
                      {c.endRepeat}
                    </button>
                  ) : null}
                </>
              ) : null}
            </div>
          </section>

          <section aria-labelledby="prog" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 id="prog" className="font-play text-xl font-bold text-plum-700">
                {c.program}
              </h2>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={undo}
                  disabled={running || !prog.length}
                  aria-label={c.undo}
                  title={c.undo}
                  className="grid size-10 place-items-center rounded-xl bg-white ring-1 ring-line disabled:opacity-40"
                >
                  <Undo2 aria-hidden="true" className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    edit((p) => p.splice(0));
                    setOpen([]);
                  }}
                  disabled={running || !prog.length}
                  aria-label={c.clear}
                  title={c.clear}
                  className="grid size-10 place-items-center rounded-xl bg-white ring-1 ring-line disabled:opacity-40"
                >
                  <Trash2 aria-hidden="true" className="size-5" />
                </button>
              </div>
            </div>
            <div className="min-h-24 rounded-3xl bg-white p-3 ring-1 ring-line">
              {prog.length ? (
                <ol className="flex flex-wrap items-center gap-1.5">{renderList(prog, [])}</ol>
              ) : (
                <p className="p-2 text-ink-muted">{c.empty}</p>
              )}
            </div>
          </section>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={go}
              disabled={running || !prog.length || open.length > 0}
              className="inline-flex min-h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-success px-6 text-xl font-bold text-white shadow-md disabled:opacity-50"
            >
              <Play aria-hidden="true" className="size-6" />
              {c.run}
            </button>
            <button
              type="button"
              onClick={reset}
              disabled={!result}
              className="inline-flex min-h-14 items-center gap-2 rounded-2xl bg-white px-5 font-bold text-plum-700 ring-1 ring-line disabled:opacity-40"
            >
              <RotateCcw aria-hidden="true" className="size-5" />
              {c.retry}
            </button>
          </div>

          {/* robotics: every step written out, to see cause and effect (§5.7) */}
          {variant === 'robotics' && result ? (
            <ol
              aria-label={c.program}
              className="max-h-48 space-y-1 overflow-y-auto rounded-2xl bg-white p-3 text-sm ring-1 ring-line"
            >
              {result.steps.slice(0, stepI).map((s, i) => (
                <li
                  key={i}
                  className={cn('flex gap-2', i === stepI - 1 && 'font-bold text-plum-700')}
                >
                  <span className="text-ink-muted">{fill(c.step, { n: i + 1 })}:</span>
                  <span>{label(s.op)}</span>
                  <span className="text-ink-muted">→ {c.facing[s.state.d]}</span>
                </li>
              ))}
              {finished && finished !== 'success' ? (
                <li className="font-bold text-sun-700">
                  ✋{' '}
                  {
                    c.hints[
                      finished === 'missed' && !find(level.grid, 'B').length ? 'short' : finished
                    ]
                  }
                </li>
              ) : null}
            </ol>
          ) : null}
        </div>
      </div>
    </div>
  );
}
