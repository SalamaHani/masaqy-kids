'use client';

import { useRef, useState, type ReactNode } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from 'motion/react';
import { ChevronsDown } from 'lucide-react';
import { cn } from '@masaqy/ui';

/**
 * Scroll-driven "feature steps" (after the sticky-scroll pattern on 21st.dev). On wide screens
 * the section pins while the page scrolls, and each stretch of scrolling moves to the next
 * step: the path fills, the step opens and the photo changes. On small screens each step is
 * its own card that rises in as it scrolls into view.
 */
export interface JourneyStep {
  title: string;
  body: string;
  image: string;
  alt: string;
  icon: ReactNode;
}

export function JourneySteps({
  steps,
  stepLabel,
  scrollHint,
}: {
  steps: JourneyStep[];
  stepLabel: string;
  scrollHint: string;
}) {
  return (
    <>
      <PinnedSteps steps={steps} stepLabel={stepLabel} scrollHint={scrollHint} />
      <StackedSteps steps={steps} />
    </>
  );
}

// ------------------------------------------------------------------ wide screens: pinned

function PinnedSteps({
  steps,
  stepLabel,
  scrollHint,
}: {
  steps: JourneyStep[];
  stepLabel: string;
  scrollHint: string;
}) {
  const n = steps.length;
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end end'] });
  // stretch the progress a little so the last step gets its own share of scrolling
  const steps01 = useTransform(scrollYProgress, [0, 0.92], [0, 1], { clamp: true });

  useMotionValueEvent(steps01, 'change', (v) => {
    const next = Math.min(n - 1, Math.floor(v * n));
    setActive((a) => (a === next ? a : next));
  });

  /** Clicking a step scrolls the page to the stretch that shows it. */
  const goTo = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const travel = el.offsetHeight - window.innerHeight;
    const y = top + travel * 0.92 * ((i + 0.5) / n);
    window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' });
  };

  const current = steps[active];
  if (!current) return null;

  return (
    <div ref={ref} className="relative mt-6 hidden lg:block" style={{ height: `${n * 80 + 20}vh` }}>
      <div className="sticky top-20 flex h-[calc(100vh-5rem)] items-center">
        <div className="grid w-full items-center gap-14 lg:grid-cols-[1fr_1.05fr]">
          {/* the path */}
          <div>
            <ol className="relative">
              {steps.map((s, i) => {
                const open = i === active;
                const done = i < active;
                return (
                  <li key={i} className="relative flex gap-4 pb-3">
                    <div className="relative flex flex-col items-center">
                      <span
                        className={cn(
                          'font-play relative z-10 flex size-12 shrink-0 items-center justify-center rounded-2xl text-lg font-bold transition-all duration-500',
                          open
                            ? 'scale-110 bg-gradient-to-br from-plum-600 to-violet-600 text-white shadow-lg shadow-plum-900/25'
                            : done
                              ? 'bg-plum-600 text-white'
                              : 'bg-white text-plum-600 ring-2 ring-plum-200',
                        )}
                        dir="ltr"
                      >
                        {open && !reduce ? (
                          <motion.span
                            aria-hidden="true"
                            className="absolute inset-0 rounded-2xl ring-2 ring-plum-500"
                            animate={{ scale: [1, 1.35], opacity: [0.8, 0] }}
                            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeOut' }}
                          />
                        ) : null}
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      {i < n - 1 ? (
                        <span
                          aria-hidden="true"
                          className="relative my-1 w-1 flex-1 rounded-full bg-plum-100"
                        >
                          <RailFill progress={steps01} i={i} n={n} />
                        </span>
                      ) : null}
                    </div>

                    <button
                      type="button"
                      aria-current={open ? 'step' : undefined}
                      onClick={() => goTo(i)}
                      className={cn(
                        'group mb-1 flex-1 rounded-[1.5rem] p-5 text-start transition-all duration-500 outline-none focus-visible:ring-4 focus-visible:ring-aqua-400',
                        open
                          ? 'bg-white shadow-xl shadow-plum-900/10 ring-1 ring-plum-100'
                          : 'opacity-60 hover:bg-white/60 hover:opacity-100',
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <span
                          aria-hidden="true"
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors duration-500',
                            open ? 'bg-aqua-500 text-white' : 'bg-aqua-500/10 text-aqua-500',
                          )}
                        >
                          {s.icon}
                        </span>
                        <span
                          className={cn(
                            'font-play text-xl font-bold transition-colors',
                            open ? 'text-plum-700' : 'text-ink',
                          )}
                        >
                          {s.title}
                        </span>
                      </span>
                      <AnimatePresence initial={false}>
                        {open && s.body ? (
                          <motion.span
                            key="body"
                            className="block overflow-hidden"
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                          >
                            <span className="block ps-12 pt-3 text-lg leading-relaxed text-ink-soft">
                              {s.body}
                            </span>
                          </motion.span>
                        ) : null}
                      </AnimatePresence>
                    </button>
                  </li>
                );
              })}
            </ol>

            {/* scroll hint, gone once the last step is reached */}
            <p
              aria-hidden="true"
              className={cn(
                'mt-4 flex items-center gap-2 ps-16 text-sm font-semibold text-plum-600 transition-opacity duration-500',
                active === n - 1 ? 'opacity-0' : 'opacity-100',
              )}
            >
              <ChevronsDown className={cn('size-4', !reduce && 'animate-bounce')} />
              {scrollHint}
            </p>
          </div>

          {/* the photo stage */}
          <PhotoStage steps={steps} active={active} stepLabel={stepLabel} progress={steps01} />
        </div>
      </div>
    </div>
  );
}

/** One segment of the path, filling as the scroll passes through its step. */
function RailFill({ progress, i, n }: { progress: MotionValue<number>; i: number; n: number }) {
  const height = useTransform(progress, [i / n, (i + 1) / n], ['0%', '100%'], { clamp: true });
  return (
    <motion.span
      style={{ height }}
      className="absolute inset-x-0 top-0 rounded-full bg-gradient-to-b from-plum-600 to-aqua-500"
    />
  );
}

function PhotoStage({
  steps,
  active,
  stepLabel,
  progress,
}: {
  steps: JourneyStep[];
  active: number;
  stepLabel: string;
  progress: MotionValue<number>;
}) {
  const reduce = useReducedMotion();
  const current = steps[active]!;
  const barWidth = useTransform(progress, [0, 1], ['0%', '100%']);
  // a slow drift of the photo as the page scrolls
  const drift = useTransform(progress, [0, 1], reduce ? [0, 0] : [-12, 12]);

  return (
    <div className="relative mx-auto w-full max-w-md">
      <div
        aria-hidden="true"
        className="absolute -inset-5 rounded-[2.5rem] border-2 border-dashed border-plum-200"
      />
      <div
        aria-hidden="true"
        className="animate-float absolute -top-8 -end-6 size-40 rounded-full bg-aqua-400/25 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="animate-float absolute -bottom-10 -start-8 size-44 rounded-full bg-plum-500/20 blur-3xl [animation-delay:-3s]"
      />
      <div className="relative aspect-[4/5] max-h-[calc(100vh-11rem)] overflow-hidden rounded-[2rem] bg-plum-100 shadow-2xl shadow-plum-900/20 ring-1 ring-white">
        <AnimatePresence initial={false}>
          <motion.div
            key={active}
            className="absolute inset-0"
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.12, filter: 'blur(6px)' }}
            animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
          >
            <motion.img
              src={current.image}
              alt={current.alt}
              width={896}
              height={1120}
              decoding="async"
              style={{ y: drift }}
              className="absolute inset-x-0 -top-4 h-[calc(100%+2rem)] w-full object-cover"
            />
          </motion.div>
        </AnimatePresence>
        <span
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-plum-900/70 to-transparent"
        />

        <span className="font-play absolute top-4 start-4 rounded-full bg-white/90 px-3 py-1 text-sm font-bold text-plum-700 shadow-lg backdrop-blur">
          {stepLabel.replace('{n}', String(active + 1)).replace('{total}', String(steps.length))}
        </span>

        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={active}
            initial={reduce ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 0.2, duration: 0.5 } }}
            exit={{ opacity: 0, y: -10, transition: { duration: 0.2 } }}
            className="absolute inset-x-5 bottom-5 flex items-center gap-3 rounded-2xl bg-white/90 p-3 shadow-xl backdrop-blur"
            aria-hidden="true"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-plum-600 to-violet-600 text-white">
              {current.icon}
            </span>
            <span className="font-play text-lg font-bold text-plum-700">{current.title}</span>
          </motion.div>
        </AnimatePresence>

        {/* overall progress along the bottom edge */}
        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-1.5 bg-white/30">
          <motion.span
            style={{ width: barWidth }}
            className="absolute inset-y-0 start-0 bg-sun-400"
          />
        </span>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ small screens: stacked

function StackedSteps({ steps }: { steps: JourneyStep[] }) {
  const reduce = useReducedMotion();
  return (
    <ol className="relative mt-10 space-y-6 lg:hidden">
      {steps.map((s, i) => (
        <motion.li
          key={i}
          initial={reduce ? false : { opacity: 0, y: 48, scale: 0.96 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden rounded-[1.75rem] bg-white shadow-xl shadow-plum-900/10 ring-1 ring-plum-100"
        >
          <div className="relative aspect-[4/3] overflow-hidden">
            <img
              src={s.image}
              alt={s.alt}
              width={896}
              height={1120}
              loading="lazy"
              decoding="async"
              className="size-full object-cover"
            />
            <span
              className="font-play absolute top-3 start-3 flex size-11 items-center justify-center rounded-2xl bg-gradient-to-br from-plum-600 to-violet-600 text-lg font-bold text-white shadow-lg"
              dir="ltr"
            >
              {String(i + 1).padStart(2, '0')}
            </span>
          </div>
          <div className="p-5">
            <h3 className="font-play flex items-center gap-3 text-xl font-bold text-plum-700">
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-aqua-500 text-white"
              >
                {s.icon}
              </span>
              {s.title}
            </h3>
            {s.body ? <p className="mt-2 leading-relaxed text-ink-soft">{s.body}</p> : null}
          </div>
        </motion.li>
      ))}
    </ol>
  );
}
