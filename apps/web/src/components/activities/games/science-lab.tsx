'use client';

import { useState } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  SCIENCE_EXPERIMENTS,
  type ActivityResultView,
  type ScienceExperiment,
} from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import {
  BigButton,
  fill,
  GameHeader,
  ListenButton,
  SoundToggle,
  useGame,
  useSound,
  type Bi,
  type GamesT,
} from './game-kit';

type ScienceT = Dictionary['kids']['science'];
type SimProps = {
  lang: Locale;
  s: ScienceT;
  onDone: () => void;
  play: (tone: number | 'good' | 'bad') => void;
};

interface Experiment {
  title: Bi;
  emoji: string;
  question: Bi;
  options: Bi[];
  answer: number;
  result: Bi;
  why: Bi;
  /** an off-screen activity: always with an adult (§5.6) */
  home: Bi;
}

const EXPERIMENTS: Record<ScienceExperiment, Experiment> = {
  magnets: {
    title: { ar: 'المغناطيس', en: 'Magnets' },
    emoji: '🧲',
    question: {
      ar: 'أيّ هذه الأشياء ينجذب إلى المغناطيس؟',
      en: 'Which of these things stick to a magnet?',
    },
    options: [
      { ar: 'الأشياء المصنوعة من الحديد', en: 'Things made of iron' },
      { ar: 'كل الأشياء', en: 'Everything' },
      { ar: 'الأشياء الخشبية', en: 'Wooden things' },
    ],
    answer: 0,
    result: {
      ar: 'المسمار والمشبك والملعقة الحديدية انجذبت، أما الخشب والبلاستيك والورق فلم تنجذب.',
      en: 'The nail, the paper clip and the steel spoon stuck; wood, plastic and paper did not.',
    },
    why: {
      ar: 'المغناطيس يجذب الحديد والأشياء التي فيها حديد فقط، ولا يجذب الخشب أو البلاستيك أو الورق.',
      en: 'A magnet pulls only iron and things that contain iron. It does not pull wood, plastic or paper.',
    },
    home: {
      ar: 'مع شخص بالغ: اجمعا أشياء آمنة من البيت وجرّبا أيها يلتصق بمغناطيس الثلاجة. لا تقرّب المغناطيس من الهاتف أو الشاشات، ولا تضع المغناطيس الصغير في فمك أبدًا.',
      en: 'With an adult: collect safe things at home and test which stick to a fridge magnet. Keep magnets away from phones and screens, and never put small magnets in your mouth.',
    },
  },
  shadows: {
    title: { ar: 'الضوء والظل', en: 'Light and shadow' },
    emoji: '🔦',
    question: {
      ar: 'ماذا يحدث للظل عندما نقرّب المصباح من اللعبة؟',
      en: 'What happens to the shadow when the torch moves closer to the toy?',
    },
    options: [
      { ar: 'يكبر', en: 'It gets bigger' },
      { ar: 'يصغر', en: 'It gets smaller' },
      { ar: 'يبقى كما هو', en: 'It stays the same' },
    ],
    answer: 0,
    result: {
      ar: 'كلما اقترب المصباح كبر الظل، وكلما ابتعد صغر.',
      en: 'The closer the torch, the bigger the shadow; the farther, the smaller.',
    },
    why: {
      ar: 'الضوء يسير في خطوط مستقيمة. اللعبة تحجب الضوء، وعندما يقترب المصباح تحجب اللعبة جزءًا أكبر منه فيكبر الظل.',
      en: 'Light travels in straight lines. The toy blocks the light, and when the torch is closer the toy blocks more of it, so the shadow grows.',
    },
    home: {
      ar: 'مع شخص بالغ: في غرفة مظلمة، سلّطا مصباحًا يدويًا على لعبة أمام الحائط وحرّكاه. لا تنظر إلى ضوء المصباح مباشرة.',
      en: 'With an adult: in a dark room, shine a torch at a toy in front of a wall and move it. Do not look straight into the light.',
    },
  },
  'float-sink': {
    title: { ar: 'يطفو أم يغرق؟', en: 'Float or sink?' },
    emoji: '🛟',
    question: { ar: 'هل تغرق الأشياء الكبيرة دائمًا؟', en: 'Do big things always sink?' },
    options: [
      { ar: 'لا، بعض الأشياء الكبيرة تطفو', en: 'No, some big things float' },
      { ar: 'نعم، الكبير يغرق دائمًا', en: 'Yes, big things always sink' },
    ],
    answer: 0,
    result: {
      ar: 'التفاحة والخشب والبطة طفت، والحجر والمفتاح والعملة غرقت، رغم أن بعضها أصغر.',
      en: 'The apple, the wood and the duck floated; the stone, the key and the coin sank, even though some are smaller.',
    },
    why: {
      ar: 'ما يهم ليس الحجم بل كثافة الشيء: الأشياء الخفيفة بالنسبة لحجمها، أو التي فيها هواء، تطفو فوق الماء.',
      en: 'What matters is not size but how heavy something is for its size. Things that are light for their size, or full of air, float.',
    },
    home: {
      ar: 'مع شخص بالغ: املآ وعاءً بالماء وجرّبا أشياء آمنة لا تتلف بالماء. امسحا الماء المنسكب كي لا يتزحلق أحد، ولا تلعب قرب الماء وحدك.',
      en: 'With an adult: fill a bowl with water and test safe things that water will not spoil. Wipe up spills so nobody slips, and never play near water alone.',
    },
  },
  motion: {
    title: { ar: 'الحركة والمنحدر', en: 'Motion on a ramp' },
    emoji: '⚽',
    question: {
      ar: 'إذا جعلنا المنحدر أكثر ميلًا، هل تصل الكرة إلى الأسفل أسرع أم أبطأ؟',
      en: 'If we make the ramp steeper, does the ball reach the bottom faster or slower?',
    },
    options: [
      { ar: 'أسرع', en: 'Faster' },
      { ar: 'أبطأ', en: 'Slower' },
      { ar: 'لا فرق', en: 'No difference' },
    ],
    answer: 0,
    result: {
      ar: 'على المنحدر الأكثر ميلًا وصلت الكرة في وقت أقصر.',
      en: 'On the steeper ramp the ball got to the bottom in less time.',
    },
    why: {
      ar: 'الجاذبية تشدّ الكرة إلى الأسفل. كلما زاد ميل المنحدر، شدّتها الجاذبية بقوة أكبر على طوله فتتسارع أكثر.',
      en: 'Gravity pulls the ball down. The steeper the ramp, the more of that pull pushes the ball along it, so it speeds up more.',
    },
    home: {
      ar: 'مع شخص بالغ: اصنعا منحدرًا من كتاب أو لوح ودحرجا كرة صغيرة، ثم ارفعا المنحدر أكثر. العبا على الأرض بعيدًا عن الدرج.',
      en: 'With an adult: make a ramp from a book or a board and roll a small ball, then raise the ramp. Play on the floor, away from stairs.',
    },
  },
  sound: {
    title: { ar: 'الصوت', en: 'Sound' },
    emoji: '🎵',
    question: {
      ar: 'أيّ لوح يُصدر صوتًا أعلى (أحدّ): اللوح الطويل أم القصير؟',
      en: 'Which bar makes a higher sound: the long one or the short one?',
    },
    options: [
      { ar: 'القصير', en: 'The short one' },
      { ar: 'الطويل', en: 'The long one' },
    ],
    answer: 0,
    result: {
      ar: 'الألواح القصيرة أصدرت أصواتًا حادة، والطويلة أصدرت أصواتًا غليظة.',
      en: 'The short bars made high sounds and the long bars made low sounds.',
    },
    why: {
      ar: 'الصوت اهتزاز. الأشياء القصيرة تهتز بسرعة أكبر فتُصدر صوتًا حادًا، والطويلة تهتز ببطء فتُصدر صوتًا غليظًا.',
      en: 'Sound is a vibration. Short things vibrate faster and make high sounds; long things vibrate slower and make low sounds.',
    },
    home: {
      ar: 'مع شخص بالغ: املآ كؤوسًا زجاجية بكميات مختلفة من الماء واطرقا عليها بملعقة خشبية برفق. تعامل مع الزجاج بحذر.',
      en: 'With an adult: fill glasses with different amounts of water and tap them gently with a wooden spoon. Handle glass carefully.',
    },
  },
  energy: {
    title: { ar: 'الطاقة الكهربائية', en: 'Electric energy' },
    emoji: '💡',
    question: {
      ar: 'هل يضيء المصباح عندما تكون الدائرة مفتوحة؟',
      en: 'Does the bulb light up when the circuit is open?',
    },
    options: [
      { ar: 'لا، يجب أن تكون الدائرة مغلقة', en: 'No, the circuit must be closed' },
      { ar: 'نعم، يضيء دائمًا', en: 'Yes, it always lights' },
    ],
    answer: 0,
    result: {
      ar: 'أضاء المصباح فقط عندما كانت البطارية في مكانها والمفتاح مغلقًا.',
      en: 'The bulb lit only when the battery was in place and the switch was closed.',
    },
    why: {
      ar: 'الكهرباء تحتاج طريقًا كاملًا (دائرة مغلقة) من البطارية إلى المصباح والعودة. المفتاح يفتح الطريق أو يغلقه، والبطارية مصدر الطاقة.',
      en: 'Electricity needs a complete path (a closed circuit) from the battery to the bulb and back. The switch opens or closes the path; the battery is the source of energy.',
    },
    home: {
      ar: 'مع شخص بالغ فقط: استخدما بطارية صغيرة ومصباحًا صغيرًا من مجموعة علمية للأطفال. لا تلمس مقابس الكهرباء في الحائط أو الأسلاك المكشوفة أبدًا.',
      en: 'Only with an adult: use a small battery and bulb from a kids’ science kit. Never touch wall sockets or bare wires.',
    },
  },
};

// ---------- the simulations ----------

const MAGNET_ITEMS: { e: string; n: Bi; iron: boolean }[] = [
  { e: '📎', n: { ar: 'مشبك ورق', en: 'Paper clip' }, iron: true },
  { e: '🪵', n: { ar: 'قطعة خشب', en: 'Piece of wood' }, iron: false },
  { e: '🔩', n: { ar: 'مسمار', en: 'Nail' }, iron: true },
  { e: '🧸', n: { ar: 'لعبة بلاستيك', en: 'Plastic toy' }, iron: false },
  { e: '🥄', n: { ar: 'ملعقة حديد', en: 'Steel spoon' }, iron: true },
  { e: '📄', n: { ar: 'ورقة', en: 'Paper' }, iron: false },
];
const FLOAT_ITEMS: { e: string; n: Bi; floats: boolean }[] = [
  { e: '🍎', n: { ar: 'تفاحة', en: 'Apple' }, floats: true },
  { e: '🪨', n: { ar: 'حجر', en: 'Stone' }, floats: false },
  { e: '🪵', n: { ar: 'خشب', en: 'Wood' }, floats: true },
  { e: '🔑', n: { ar: 'مفتاح', en: 'Key' }, floats: false },
  { e: '🦆', n: { ar: 'بطة مطاطية', en: 'Rubber duck' }, floats: true },
  { e: '🪙', n: { ar: 'عملة', en: 'Coin' }, floats: false },
];

function TestGrid<T extends { e: string; n: Bi }>({
  items,
  lang,
  s,
  verdict,
  onDone,
  play,
  scene,
}: SimProps & {
  items: T[];
  verdict: (i: T) => { ok: boolean; text: string };
  scene: (tested: T[]) => React.ReactNode;
}) {
  const [tested, setTested] = useState<number[]>([]);
  const test = (i: number) => {
    if (tested.includes(i)) return;
    const next = [...tested, i];
    setTested(next);
    play(verdict(items[i]!).ok ? 'good' : 'bad');
    if (next.length === items.length) onDone();
  };
  return (
    <div className="space-y-4">
      {scene(tested.map((i) => items[i]!))}
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {items.map((it, i) => {
          const v = tested.includes(i) ? verdict(it) : null;
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => test(i)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-2xl bg-white p-3 text-start ring-1 ring-line transition hover:ring-plum-300',
                  v && (v.ok ? 'bg-success-bg ring-success' : 'bg-lilac-50'),
                )}
              >
                <span aria-hidden="true" className="text-4xl">
                  {it.e}
                </span>
                <span>
                  <span className="block font-semibold">{it.n[lang]}</span>
                  {v ? <span className="text-sm font-bold">{v.text}</span> : null}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="text-center text-ink-soft">
        {fill(s.tested, { n: tested.length, total: items.length })}
      </p>
    </div>
  );
}

function Magnets(p: SimProps) {
  return (
    <TestGrid
      {...p}
      items={MAGNET_ITEMS}
      verdict={(i) => ({ ok: i.iron, text: i.iron ? p.s.sticks : p.s.notSticks })}
      scene={(tested) => (
        <div className="flex min-h-24 items-center justify-center gap-2 rounded-3xl bg-lilac-50 p-4">
          <span aria-hidden="true" className="text-6xl">
            🧲
          </span>
          {tested
            .filter((i) => i.iron)
            .map((i) => (
              <span key={i.e} aria-hidden="true" className="animate-bounce text-4xl">
                {i.e}
              </span>
            ))}
        </div>
      )}
    />
  );
}

function FloatSink(p: SimProps) {
  return (
    <TestGrid
      {...p}
      items={FLOAT_ITEMS}
      verdict={(i) => ({ ok: true, text: i.floats ? p.s.floats : p.s.sinks })}
      scene={(tested) => (
        <div className="relative h-44 overflow-hidden rounded-3xl bg-sky-100 ring-1 ring-line">
          <div className="absolute inset-x-0 bottom-0 h-3/4 bg-gradient-to-b from-sky-300 to-blue-600/80" />
          {tested.map((it, k) => (
            <span
              key={it.e}
              aria-hidden="true"
              className="absolute text-4xl transition-all duration-700"
              style={{ insetInlineStart: `${8 + k * 15}%`, top: it.floats ? '18%' : '72%' }}
            >
              {it.e}
            </span>
          ))}
        </div>
      )}
    />
  );
}

function Shadows({ s, onDone }: SimProps) {
  const [d, setD] = useState(70);
  const [seen, setSeen] = useState({ near: false, far: false });
  const size = Math.round(40 + (100 - d) * 1.6);
  const change = (v: number) => {
    setD(v);
    const next = { near: seen.near || v <= 30, far: seen.far || v >= 80 };
    setSeen(next);
    if (next.near && next.far) onDone();
  };
  return (
    <div className="space-y-4">
      <svg viewBox="0 0 400 200" className="w-full rounded-3xl bg-slate-800" aria-hidden="true">
        <rect x="360" y="0" width="40" height="200" fill="#e0e0e0" />
        <ellipse cx="370" cy="100" rx={size / 6} ry={size / 2} fill="#37474f" />
        <circle cx="250" cy="100" r="18" fill="#ff7043" />
        <g transform={`translate(${20 + (100 - d) * 1.6} 85)`}>
          <rect width="34" height="30" rx="6" fill="#fdd835" />
          <path d="M34 4 L60 -10 L60 40 L34 26Z" fill="#fff59d" opacity="0.6" />
        </g>
      </svg>
      <label className="block space-y-2">
        <span className="font-semibold">{s.distance}</span>
        <input
          type="range"
          min={10}
          max={100}
          value={d}
          onChange={(e) => change(Number(e.target.value))}
          className="w-full accent-plum-600"
        />
      </label>
    </div>
  );
}

function Motion({ s, onDone, play }: SimProps) {
  const [angle, setAngle] = useState(15);
  const [rolling, setRolling] = useState(false);
  const [times, setTimes] = useState<{ angle: number; t: number }[]>([]);
  const t = Math.round((2.4 / Math.sqrt(Math.sin((angle * Math.PI) / 180))) * 10) / 10;
  const release = () => {
    setRolling(true);
    play(520);
    setTimeout(() => {
      setRolling(false);
      play('good');
      const next = [...times.filter((x) => x.angle !== angle), { angle, t }];
      setTimes(next);
      if (
        new Set(next.map((x) => x.angle)).size >= 2 &&
        Math.max(...next.map((x) => x.angle)) - Math.min(...next.map((x) => x.angle)) >= 10
      )
        onDone();
    }, t * 400);
  };
  const rad = (angle * Math.PI) / 180;
  const len = 300;
  const top = { x: 40, y: 180 - Math.sin(rad) * len };
  const end = { x: 40 + Math.cos(rad) * len, y: 180 };
  return (
    <div className="space-y-4">
      <svg viewBox="0 0 400 200" className="w-full rounded-3xl bg-lilac-50" aria-hidden="true">
        <path
          d={`M${top.x} ${top.y} L${end.x} ${end.y} L${top.x} 180Z`}
          fill="#bcaaa4"
          stroke="#6d4c41"
          strokeWidth="3"
        />
        <circle
          r="14"
          fill="#e53935"
          style={{
            transform: `translate(${rolling ? end.x - 10 : top.x + 10}px, ${(rolling ? end.y : top.y + 4) - 16}px)`,
            transition: rolling ? `transform ${t * 400}ms cubic-bezier(.5,0,1,1)` : 'none',
          }}
        />
      </svg>
      <label className="block space-y-2">
        <span className="font-semibold">
          {s.angle}: {angle}°
        </span>
        <input
          type="range"
          min={10}
          max={45}
          step={5}
          value={angle}
          disabled={rolling}
          onChange={(e) => setAngle(Number(e.target.value))}
          className="w-full accent-plum-600"
        />
      </label>
      <BigButton onClick={release} disabled={rolling}>
        {s.release}
      </BigButton>
      <ul className="flex flex-wrap gap-2">
        {times.map((x) => (
          <li
            key={x.angle}
            className="rounded-full bg-white px-3 py-1 text-sm font-semibold ring-1 ring-line"
          >
            {x.angle}° → {fill(s.time, { s: x.t })}
          </li>
        ))}
      </ul>
    </div>
  );
}

const BARS = [
  { len: 100, f: 262, c: '#e53935' },
  { len: 88, f: 294, c: '#fb8c00' },
  { len: 77, f: 330, c: '#fdd835' },
  { len: 68, f: 392, c: '#43a047' },
  { len: 58, f: 440, c: '#1e88e5' },
  { len: 50, f: 523, c: '#8e24aa' },
];
function Sound({ s, onDone, play }: SimProps) {
  const [hit, setHit] = useState<Set<number>>(new Set());
  const [last, setLast] = useState<number | null>(null);
  const strike = (i: number) => {
    play(BARS[i]!.f);
    setLast(i);
    const next = new Set(hit).add(i);
    setHit(next);
    if (next.size === BARS.length) onDone();
  };
  return (
    <div className="space-y-3">
      <div className="flex items-end justify-center gap-2 rounded-3xl bg-lilac-50 p-6">
        {BARS.map((b, i) => (
          <button
            key={i}
            type="button"
            onClick={() => strike(i)}
            aria-label={fill(s.bar, { n: b.len })}
            className={cn(
              'w-12 rounded-xl shadow transition active:scale-95',
              last === i && 'ring-4 ring-plum-500',
            )}
            style={{ height: `${b.len * 1.8}px`, background: b.c }}
          />
        ))}
      </div>
      <p className="text-center text-ink-soft">
        {fill(s.tested, { n: hit.size, total: BARS.length })}
      </p>
    </div>
  );
}

function Energy({ s, onDone, play }: SimProps) {
  const [closed, setClosed] = useState(false);
  const [battery, setBattery] = useState(true);
  const [seen, setSeen] = useState({ on: false, offAfter: false });
  const lit = closed && battery;
  const update = (c: boolean, b: boolean) => {
    setClosed(c);
    setBattery(b);
    const on = c && b;
    play(on ? 'good' : 330);
    const next = { on: seen.on || on, offAfter: seen.offAfter || (seen.on && !on) };
    setSeen(next);
    if (next.on && next.offAfter) onDone();
  };
  return (
    <div className="space-y-4">
      <svg
        viewBox="0 0 400 220"
        className="w-full rounded-3xl bg-slate-50 ring-1 ring-line"
        aria-hidden="true"
      >
        <path
          d="M60 60 H180 M240 60 H340 V170 H60 V60"
          fill="none"
          stroke="#455a64"
          strokeWidth="6"
          strokeLinejoin="round"
        />
        <path
          d={closed ? 'M180 60 L240 60' : 'M180 60 L232 26'}
          stroke="#455a64"
          strokeWidth="6"
          strokeLinecap="round"
          style={{ transition: 'all 200ms' }}
        />
        <circle cx="180" cy="60" r="7" fill="#263238" />
        <circle cx="240" cy="60" r="7" fill="#263238" />
        {battery ? (
          <g>
            <rect
              x="160"
              y="150"
              width="80"
              height="40"
              rx="6"
              fill="#43a047"
              stroke="#1b5e20"
              strokeWidth="3"
            />
            <text x="200" y="177" textAnchor="middle" fontSize="20" fontWeight="bold" fill="#fff">
              + −
            </text>
          </g>
        ) : (
          <rect
            x="160"
            y="150"
            width="80"
            height="40"
            rx="6"
            fill="none"
            stroke="#b0bec5"
            strokeWidth="3"
            strokeDasharray="6 6"
          />
        )}
        {lit ? <circle cx="340" cy="110" r="44" fill="#fff59d" opacity="0.7" /> : null}
        <circle
          cx="340"
          cy="110"
          r="24"
          fill={lit ? '#ffeb3b' : '#eceff1'}
          stroke="#263238"
          strokeWidth="3"
        />
      </svg>
      <div className="flex flex-wrap gap-3">
        <BigButton onClick={() => update(!closed, battery)}>
          {closed ? s.switchOff : s.switchOn}
        </BigButton>
        <BigButton onClick={() => update(closed, !battery)} outline>
          🔋 {battery ? '−' : '+'}
        </BigButton>
      </div>
    </div>
  );
}

const SIMS: Record<ScienceExperiment, (p: SimProps) => React.ReactNode> = {
  magnets: Magnets,
  shadows: Shadows,
  'float-sink': FloatSink,
  motion: Motion,
  sound: Sound,
  energy: Energy,
};

// ---------- the lab ----------

/** Science Lab (§5.6): pick an experiment, predict, try it, see what happened and why. */
export function ScienceLab({
  t,
  s,
  lang,
  title,
  progress,
}: {
  t: GamesT;
  s: ScienceT;
  lang: Locale;
  title: string;
  progress: ActivityResultView[];
}) {
  const game = useGame('science-lab', progress);
  const sound = useSound();
  const [exp, setExp] = useState<ScienceExperiment | null>(null);
  const [stage, setStage] = useState<'question' | 'try' | 'result'>('question');
  const [guess, setGuess] = useState<number | null>(null);
  const [tried, setTried] = useState(false);

  const header = (
    <GameHeader
      title={title}
      lang={lang}
      t={t}
      right={<SoundToggle t={t} on={sound.on} toggle={sound.toggle} />}
    />
  );
  const open = (k: ScienceExperiment) => {
    game.touch();
    setExp(k);
    setStage('question');
    setGuess(null);
    setTried(false);
  };

  if (!exp)
    return (
      <div className="space-y-6">
        {header}
        <h2 className="font-play text-2xl font-bold text-plum-700">{s.pick}</h2>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SCIENCE_EXPERIMENTS.map((k) => {
            const e = EXPERIMENTS[k];
            const done = game.starsOf(k) > 0;
            return (
              <li key={k}>
                <button
                  type="button"
                  onClick={() => open(k)}
                  className="flex w-full items-center gap-4 rounded-3xl bg-white p-5 text-start ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <span
                    aria-hidden="true"
                    className="grid size-16 place-items-center rounded-2xl bg-lilac-50 text-4xl"
                  >
                    {e.emoji}
                  </span>
                  <span className="flex-1">
                    <span className="block font-play text-xl font-bold">{e.title[lang]}</span>
                    {done ? (
                      <span className="inline-flex items-center gap-1 text-sm font-semibold text-success">
                        <CheckCircle2 aria-hidden="true" className="size-4" />
                        {s.done}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    );

  const e = EXPERIMENTS[exp];
  const Sim = SIMS[exp];
  const right = guess === e.answer;
  const finish = () => {
    sound.play('win');
    void game.save(exp, right ? 3 : 2, right ? 1 : 0);
    setExp(null);
  };

  return (
    <div className="space-y-5">
      {header}
      <div className="flex items-center gap-3">
        <span aria-hidden="true" className="text-5xl">
          {e.emoji}
        </span>
        <h2 className="font-play text-3xl font-bold text-ink">{e.title[lang]}</h2>
      </div>
      <ol className="flex gap-2 text-sm font-semibold" aria-hidden="true">
        {[s.predict, s.tryIt, s.result].map((x, i) => (
          <li
            key={x}
            className={cn(
              'rounded-full px-3 py-1',
              ['question', 'try', 'result'].indexOf(stage) >= i
                ? 'bg-plum-600 text-white'
                : 'bg-white text-ink-muted ring-1 ring-line',
            )}
          >
            {i + 1}. {x}
          </li>
        ))}
      </ol>

      <section className="space-y-3 rounded-3xl bg-white p-5 ring-1 ring-line">
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex-1 text-xl font-bold">
            <span className="sr-only">{s.question}: </span>
            {e.question[lang]}
          </p>
          <ListenButton t={t} text={e.question[lang]} lang={lang} />
        </div>
        {stage === 'question' ? (
          <>
            <h3 className="font-semibold text-plum-700">{s.predict}</h3>
            <div role="radiogroup" className="flex flex-wrap gap-3">
              {e.options.map((o, i) => (
                <button
                  key={i}
                  type="button"
                  role="radio"
                  aria-checked={guess === i}
                  onClick={() => setGuess(i)}
                  className={cn(
                    'min-h-12 rounded-2xl px-5 font-bold ring-1 transition',
                    guess === i
                      ? 'bg-plum-600 text-white ring-plum-600'
                      : 'bg-lilac-50 text-ink ring-line hover:ring-plum-300',
                  )}
                >
                  {o[lang]}
                </button>
              ))}
            </div>
            <BigButton onClick={() => setStage('try')} disabled={guess === null}>
              {s.tryIt}
            </BigButton>
          </>
        ) : null}
      </section>

      {stage === 'try' ? (
        <section className="space-y-4">
          <h3 className="font-play text-2xl font-bold text-plum-700">{s.tryIt}</h3>
          <Sim lang={lang} s={s} onDone={() => setTried(true)} play={sound.play} />
          {!tried ? <p className="text-center text-ink-muted">{s.keepTrying}</p> : null}
          <BigButton onClick={() => setStage('result')} disabled={!tried}>
            {s.continue}
          </BigButton>
        </section>
      ) : null}

      {stage === 'result' ? (
        <section className="space-y-4">
          <p
            role="status"
            className={cn(
              'text-center text-2xl font-bold',
              right ? 'text-success' : 'text-sun-700',
            )}
          >
            {right ? s.rightGuess : s.wrongGuess}
          </p>
          <div className="space-y-2 rounded-3xl bg-white p-5 ring-1 ring-line">
            <h3 className="font-play text-xl font-bold text-plum-700">{s.result}</h3>
            <p className="text-lg">{e.result[lang]}</p>
            <h3 className="font-play text-xl font-bold text-plum-700">{s.why}</h3>
            <p className="text-lg">{e.why[lang]}</p>
            <ListenButton t={t} text={`${e.result[lang]} ${e.why[lang]}`} lang={lang} />
          </div>
          <div className="flex gap-3 rounded-3xl border-2 border-sun-400 bg-sun-50 p-5">
            <ShieldAlert aria-hidden="true" className="size-7 shrink-0 text-sun-700" />
            <div>
              <h3 className="font-bold">
                {s.home} · <span className="text-sun-800">{s.adult}</span>
              </h3>
              <p>{e.home[lang]}</p>
            </div>
          </div>
          <BigButton onClick={finish}>{s.finish}</BigButton>
        </section>
      ) : null}
    </div>
  );
}
