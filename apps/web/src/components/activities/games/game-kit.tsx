'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Lock, Star, Volume2, VolumeX } from 'lucide-react';
import type { ActivityResultView } from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import { useActivitySession } from '../session';

export type GamesT = Dictionary['kids']['games'];
export type Bi = { ar: string; en: string };

export const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;
export function shuffle<T>(xs: readonly T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
export const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ''));

// ---------- results ----------

/**
 * One game's session (time for the parent's log) and results: the best stars per level,
 * experiment or story, saved through our route so the next level opens.
 */
export function useGame(activity: string, initial: ActivityResultView[]) {
  const { touch, report } = useActivitySession(activity);
  const [results, setResults] = useState(initial);
  const [saveFailed, setSaveFailed] = useState(false);

  const save = useCallback(
    async (key: string, stars: number, score: number) => {
      touch();
      // shown at once; the server keeps the best anyway
      setResults((rs) => {
        const old = rs.find((r) => r.key === key);
        const next: ActivityResultView = {
          key,
          stars: Math.max(stars, old?.stars ?? 0),
          bestScore: Math.max(score, old?.bestScore ?? 0),
          plays: (old?.plays ?? 0) + 1,
          firstCompletedAt: old?.firstCompletedAt ?? new Date().toISOString(),
        };
        return [...rs.filter((r) => r.key !== key), next];
      });
      const res = await fetch('/api/play/results', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ activity, key, stars, score }),
      }).catch(() => null);
      setSaveFailed(!res?.ok);
      report(true);
    },
    [activity, touch, report],
  );

  const starsOf = (key: string) => results.find((r) => r.key === key)?.stars ?? 0;
  /** levels 1…n: the first not yet finished is open, every finished one can be replayed */
  const unlocked = (count: number) => {
    let n = 1;
    while (n < count && starsOf(String(n)) > 0) n++;
    return n;
  };
  return { touch, save, results, starsOf, unlocked, saveFailed };
}

// ---------- pieces ----------

export function Stars({
  n,
  size = 'md',
  label,
}: {
  n: number;
  size?: 'sm' | 'md' | 'lg';
  label?: string;
}) {
  const cls = size === 'sm' ? 'size-4' : size === 'lg' ? 'size-12' : 'size-6';
  return (
    <span
      className="inline-flex gap-0.5"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {[1, 2, 3].map((i) => (
        <Star
          key={i}
          aria-hidden="true"
          className={cn(
            cls,
            i <= n ? 'fill-sun-400 text-sun-400' : 'fill-transparent text-ink-muted/40',
          )}
        />
      ))}
    </span>
  );
}

export function LevelMap({
  t,
  count,
  starsOf,
  unlocked,
  onPick,
}: {
  t: GamesT;
  count: number;
  starsOf: (key: string) => number;
  unlocked: number;
  onPick: (level: number) => void;
}) {
  return (
    <section aria-labelledby="levels" className="space-y-3">
      <h2 id="levels" className="font-play text-2xl font-bold text-plum-700">
        {t.levels}
      </h2>
      <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {Array.from({ length: count }, (_, i) => i + 1).map((n) => {
          const open = n <= unlocked;
          const s = starsOf(String(n));
          return (
            <li key={n}>
              <button
                type="button"
                disabled={!open}
                onClick={() => onPick(n)}
                title={open ? undefined : t.locked}
                className={cn(
                  'flex w-full flex-col items-center gap-1.5 rounded-3xl p-4 ring-1 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/40',
                  open
                    ? 'bg-white ring-line hover:-translate-y-0.5 hover:shadow-lg'
                    : 'bg-white/50 text-ink-muted ring-line/60',
                  n === unlocked && !s && 'ring-2 ring-plum-500',
                )}
              >
                <span className="font-play text-3xl font-bold">{n}</span>
                <span className="sr-only">{fill(t.level, { n })}</span>
                {open ? (
                  <Stars n={s} size="sm" label={fill(t.stars, { n: s })} />
                ) : (
                  <Lock aria-label={t.locked} className="size-4" />
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** The end of a level: stars and what to do next. */
export function LevelDone({
  t,
  stars,
  detail,
  onNext,
  onReplay,
  onLevels,
  saveFailed,
}: {
  t: GamesT;
  stars: number;
  detail?: string;
  onNext?: () => void;
  onReplay: () => void;
  onLevels: () => void;
  saveFailed: boolean;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div className="space-y-4 rounded-[2rem] bg-white p-8 text-center shadow-lg ring-1 ring-line">
      <h2
        ref={ref}
        tabIndex={-1}
        className="font-play text-4xl font-bold text-plum-700 focus:outline-none"
      >
        {t.levelDone}
      </h2>
      <Stars n={stars} size="lg" label={fill(t.stars, { n: stars })} />
      {detail ? <p className="text-lg text-ink-soft">{detail}</p> : null}
      {saveFailed ? <p className="text-sm text-danger">{t.saveError}</p> : null}
      <div className="flex flex-wrap justify-center gap-3">
        {onNext ? <BigButton onClick={onNext}>{t.next}</BigButton> : null}
        <BigButton onClick={onReplay} outline>
          {t.replay}
        </BigButton>
        <BigButton onClick={onLevels} outline>
          {t.backToLevels}
        </BigButton>
      </div>
      {!onNext ? <p className="text-ink-soft">{t.allDone}</p> : null}
    </div>
  );
}

export function BigButton({
  children,
  onClick,
  outline,
  disabled,
  className,
}: {
  children: ReactNode;
  onClick: () => void;
  outline?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl px-6 text-lg font-bold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/40 disabled:opacity-50',
        outline
          ? 'bg-white text-plum-700 ring-1 ring-line hover:ring-plum-300'
          : 'bg-plum-600 text-white shadow-md hover:bg-plum-700',
        className,
      )}
    >
      {children}
    </button>
  );
}

/** Encouraging feedback, read out to screen readers. */
export function Feedback({ msg }: { msg: { ok: boolean; text: string } | null }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        'min-h-8 text-center text-xl font-bold transition',
        msg ? 'opacity-100' : 'opacity-0',
        msg?.ok ? 'text-success' : 'text-sun-700',
      )}
    >
      {msg?.text}
    </p>
  );
}

export function GameHeader({
  title,
  lang,
  t,
  right,
}: {
  title: string;
  lang: Locale;
  t: GamesT;
  right?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-play text-3xl font-bold text-plum-700">{title}</h1>
      <div className="flex items-center gap-3">
        {right}
        <Link href={`/${lang}/kids/center`} className="font-semibold text-blue-600 hover:underline">
          {t.back}
        </Link>
      </div>
    </div>
  );
}

// ---------- sound (optional, §5.4) ----------

type Tone = 'good' | 'bad' | 'flip' | 'win';
const TONES: Record<Tone, [number, number][]> = {
  good: [
    [660, 0.08],
    [880, 0.12],
  ],
  bad: [[220, 0.18]],
  flip: [[520, 0.05]],
  win: [
    [523, 0.1],
    [659, 0.1],
    [784, 0.1],
    [1047, 0.25],
  ],
};

/** Short tones made in the browser (no files); off with one switch, remembered on this device. */
export function useSound() {
  const [on, setOn] = useState(true);
  const ctx = useRef<AudioContext | null>(null);
  useEffect(() => setOn(localStorage.getItem('mk-sound') !== 'off'), []);
  const toggle = () =>
    setOn((v) => {
      localStorage.setItem('mk-sound', v ? 'off' : 'on');
      return !v;
    });
  const play = useCallback(
    (tone: Tone | number) => {
      if (!on || typeof window === 'undefined') return;
      try {
        ctx.current ??= new AudioContext();
        const c = ctx.current;
        let at = c.currentTime;
        const notes: [number, number][] = typeof tone === 'number' ? [[tone, 0.35]] : TONES[tone];
        for (const [f, d] of notes) {
          const o = c.createOscillator();
          const g = c.createGain();
          o.type = 'sine';
          o.frequency.value = f;
          g.gain.setValueAtTime(0.12, at);
          g.gain.exponentialRampToValueAtTime(0.001, at + d);
          o.connect(g).connect(c.destination);
          o.start(at);
          o.stop(at + d);
          at += d * 0.9;
        }
      } catch {
        // no audio: the game works without it
      }
    },
    [on],
  );
  return { on, toggle, play };
}

export function SoundToggle({ t, on, toggle }: { t: GamesT; on: boolean; toggle: () => void }) {
  const Icon = on ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label={on ? t.soundOn : t.soundOff}
      title={on ? t.soundOn : t.soundOff}
      className="grid size-11 place-items-center rounded-full bg-white text-plum-700 ring-1 ring-line hover:ring-plum-300"
    >
      <Icon aria-hidden="true" className="size-5" />
    </button>
  );
}

// ---------- reading aloud (optional narration, §5.8) ----------

/** Reads text aloud with the browser's own voice (nothing is sent anywhere). */
export function useSpeech(lang: Locale) {
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(false);
  useEffect(() => {
    setSupported('speechSynthesis' in window);
    return () => window.speechSynthesis?.cancel();
  }, []);
  const speak = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    u.rate = 0.9;
    u.onend = () => setSpeaking(false);
    u.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };
  const stop = () => {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };
  return { speak, stop, speaking, supported };
}

export function ListenButton({ t, text, lang }: { t: GamesT; text: string; lang: Locale }) {
  const { speak, stop, speaking, supported } = useSpeech(lang);
  if (!supported) return null;
  const Icon = speaking ? VolumeX : Volume2;
  return (
    <button
      type="button"
      onClick={() => (speaking ? stop() : speak(text))}
      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-4 font-semibold text-plum-700 ring-1 ring-line hover:ring-plum-300"
    >
      <Icon aria-hidden="true" className="size-5" />
      {speaking ? t.stop : t.listen}
    </button>
  );
}
