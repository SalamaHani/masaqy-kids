// The grid engine behind Maze Coding (§5.5) and Virtual Robotics (§5.7). Plain data and
// functions, no React, so the levels can be checked by a script.
//
// Grid cells: S start · G goal · B battery (robotics: collect all before the goal)
//             # wall · X box (an obstacle) · . floor. Outside the grid is off the path.

export type Dir = 'N' | 'E' | 'S' | 'W';
export type Op = 'F' | 'L' | 'R';
export type Cmd = { op: Op } | { op: 'repeat'; n: number; body: Cmd[] };

export interface CodeLevel {
  grid: string[];
  dir: Dir;
  /** the shortest good program; absent: the shortest one without repeat (computed) */
  par?: number;
  /** the most commands allowed; absent: par + 4 */
  max?: number;
  /** a nudge shown before the first run */
  tip?: { ar: string; en: string };
}

export type Outcome = 'success' | 'wall' | 'box' | 'off' | 'short' | 'missed';
export interface State {
  x: number;
  y: number;
  d: Dir;
  /** batteries picked up so far, as "x,y" */
  got: string[];
}
export interface Step {
  op: Op;
  /** the path of the command in the program (top level index, then inside repeats) */
  at: number[];
  state: State;
}
export interface RunResult {
  outcome: Outcome;
  steps: Step[];
}

const TURN_R: Record<Dir, Dir> = { N: 'E', E: 'S', S: 'W', W: 'N' };
const TURN_L: Record<Dir, Dir> = { N: 'W', W: 'S', S: 'E', E: 'N' };
const MOVE: Record<Dir, [number, number]> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };
const MAX_STEPS = 400;

export function find(grid: string[], ch: string): [number, number][] {
  const out: [number, number][] = [];
  grid.forEach((row, y) => [...row].forEach((c, x) => c === ch && out.push([x, y])));
  return out;
}
export const cellAt = (grid: string[], x: number, y: number) => grid[y]?.[x];

/** commands as the child counts them: a repeat block is one, plus what is inside */
export function count(cmds: Cmd[]): number {
  return cmds.reduce((n, c) => n + (c.op === 'repeat' ? 1 + count(c.body) : 1), 0);
}

export function flatten(cmds: Cmd[], at: number[] = []): { op: Op; at: number[] }[] {
  const out: { op: Op; at: number[] }[] = [];
  cmds.forEach((c, i) => {
    if (c.op === 'repeat') for (let k = 0; k < c.n; k++) out.push(...flatten(c.body, [...at, i]));
    else out.push({ op: c.op, at: [...at, i] });
  });
  return out;
}

export function startState(level: CodeLevel): State {
  const [s] = find(level.grid, 'S');
  return { x: s![0], y: s![1], d: level.dir, got: [] };
}

/** One move: the next state, or why the robot stopped. */
function apply(
  level: CodeLevel,
  s: State,
  op: Op,
): State | Exclude<Outcome, 'success' | 'short' | 'missed'> {
  if (op === 'L') return { ...s, d: TURN_L[s.d] };
  if (op === 'R') return { ...s, d: TURN_R[s.d] };
  const [dx, dy] = MOVE[s.d];
  const x = s.x + dx;
  const y = s.y + dy;
  const c = cellAt(level.grid, x, y);
  if (c === undefined) return 'off';
  if (c === '#') return 'wall';
  if (c === 'X') return 'box';
  const key = `${x},${y}`;
  return { x, y, d: s.d, got: c === 'B' && !s.got.includes(key) ? [...s.got, key] : s.got };
}

const batteries = (level: CodeLevel) => find(level.grid, 'B').length;
const atGoal = (level: CodeLevel, s: State) => cellAt(level.grid, s.x, s.y) === 'G';

/** Runs a program; stops on a bump, or as soon as the goal is reached with every battery. */
export function run(level: CodeLevel, program: Cmd[]): RunResult {
  const need = batteries(level);
  let s = startState(level);
  const steps: Step[] = [];
  for (const f of flatten(program).slice(0, MAX_STEPS)) {
    const next = apply(level, s, f.op);
    if (typeof next === 'string') return { outcome: next, steps };
    s = next;
    steps.push({ op: f.op, at: f.at, state: s });
    if (atGoal(level, s) && s.got.length === need) return { outcome: 'success', steps };
  }
  return {
    outcome: atGoal(level, s) ? 'missed' : need && s.got.length < need ? 'missed' : 'short',
    steps,
  };
}

/** The fewest plain commands (no repeat) that solve the level, or null. */
export function shortest(level: CodeLevel): number | null {
  const need = batteries(level);
  const start = startState(level);
  const key = (s: State) => `${s.x},${s.y},${s.d},${[...s.got].sort().join(';')}`;
  const seen = new Set([key(start)]);
  let frontier = [start];
  for (let depth = 1; depth <= 60 && frontier.length; depth++) {
    const next: State[] = [];
    for (const s of frontier)
      for (const op of ['F', 'L', 'R'] as const) {
        const n = apply(level, s, op);
        if (typeof n === 'string') continue;
        if (atGoal(level, n) && n.got.length === need) return depth;
        const k = key(n);
        if (!seen.has(k)) {
          seen.add(k);
          next.push(n);
        }
      }
    frontier = next;
  }
  return null;
}

export function limits(level: CodeLevel): { par: number; max: number } {
  const par = level.par ?? shortest(level) ?? 99;
  return { par, max: level.max ?? par + 4 };
}

/** 3 stars for a program as short as the best, 2 for a little longer, 1 otherwise. */
export const starsFor = (level: CodeLevel, used: number) => {
  const { par } = limits(level);
  return used <= par ? 3 : used <= par + 2 ? 2 : 1;
};

// ---------- levels ----------

/** Maze Coding: forward and turns only, walls get gradually twistier. */
export const MAZE_LEVELS: CodeLevel[] = [
  {
    grid: ['S...G'],
    dir: 'E',
    tip: {
      ar: 'اضغط «تقدّم» حتى يصل الروبوت إلى العلم.',
      en: 'Press "Forward" until the robot reaches the flag.',
    },
  },
  {
    grid: ['S..#', '##.#', '##..', '###G'],
    dir: 'E',
    tip: {
      ar: 'عندما يصل الروبوت إلى الزاوية، أدِره قبل أن يتقدّم.',
      en: 'When the robot reaches a corner, turn it before moving on.',
    },
  },
  { grid: ['S.#....', '.##.##.', '....#..', '##.##.#', 'G..#...'], dir: 'E' },
  { grid: ['S.#...', '..#.#.', '.##.#.', '....#.', '#.###.', '#....G'], dir: 'E' },
  { grid: ['S.#...', '#.#.#.', '#...#G'], dir: 'E' },
  {
    grid: ['G.#...', '#.#.#.', '#...#.', '#####S'],
    dir: 'N',
    tip: {
      ar: 'انتبه: الروبوت يبدأ متجهًا إلى الأعلى.',
      en: 'Careful: the robot starts facing up.',
    },
  },
  {
    grid: ['S.#....#', '.##.##.#', '...#...#', '#.#..#.#', '#...##..', '###.#.#.', 'G...#...'],
    dir: 'E',
  },
  { grid: ['S....', '####.', '.....', '.####', '....G'], dir: 'E' },
  { grid: ['#S#....', '#.#.##.', '#...#..', '####..#', 'G.....#'], dir: 'S' },
  { grid: ['S..#...', '#.##.#.', '#....#.', '####.#.', '...#...', '.#.###.', 'G#.....'], dir: 'E' },
];

/** Virtual Robotics: boxes to avoid, batteries to collect, and repeat blocks for patterns. */
export const ROBOT_LEVELS: CodeLevel[] = [
  {
    grid: ['S.....G'],
    dir: 'E',
    par: 2,
    max: 3,
    tip: {
      ar: 'استخدم «كرّر» ليتقدّم الروبوت 6 مرات بأمرين فقط.',
      en: 'Use "Repeat" to move forward 6 times with just two commands.',
    },
  },
  { grid: ['S.B.B.B.G'], dir: 'E', par: 2, max: 3 },
  {
    grid: ['S..B', '.XX.', '.XX.', 'G..B'],
    dir: 'E',
    par: 5,
    max: 6,
    tip: {
      ar: 'الطريق يتكرّر: تقدّم ثلاث مرات ثم انعطف.',
      en: 'The path repeats: forward three times, then turn.',
    },
  },
  {
    grid: ['S.XXX', 'X..XX', 'XX..X', 'XXX.G'],
    dir: 'E',
    par: 5,
    max: 6,
    tip: {
      ar: 'درج: تقدّم، انعطف، تقدّم، انعطف… ثم كرّر.',
      en: 'Stairs: forward, turn, forward, turn… then repeat.',
    },
  },
  { grid: ['S.X..', '..X.B', '....X', 'XBX..', '...XG'], dir: 'E' },
  { grid: ['SB.B.B.', 'XXXXXX.', 'G.B.B.B'], dir: 'E', par: 8, max: 10 },
  {
    grid: ['S....', 'XXXX.', 'B.GX.', '.XXX.', '.....'],
    dir: 'E',
    par: 9,
    max: 11,
    tip: { ar: 'يمكنك وضع «كرّر» داخل «كرّر».', en: 'You can put a "Repeat" inside a "Repeat".' },
  },
  { grid: ['S..X..', '.X.B.X', '.X.XX.', 'BX....', '...XXB', 'XX...G'], dir: 'E' },
];
