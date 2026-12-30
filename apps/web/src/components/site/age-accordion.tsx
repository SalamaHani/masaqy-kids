'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { cn } from '@masaqy/ui';

/**
 * Expanding image accordion (after the "image accordion" pattern on 21st.dev): one panel per
 * age band, the open one grows to show its photo and story. It advances by itself until the
 * visitor points at it or moves focus into it, and holds still for reduced motion.
 */
export interface AgeStage {
  title: string;
  body: string;
  image: string;
  alt: string;
  href: string;
  icon: ReactNode;
  tone: string;
  badge: string;
}

const AUTOPLAY_MS = 5500;

export function AgeAccordion({
  stages,
  dir,
  cta,
}: {
  stages: AgeStage[];
  dir: 'rtl' | 'ltr';
  cta: string;
}) {
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  const reduce = useReducedMotion();
  const Arrow = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const autoplay = !paused && !reduce && stages.length > 1;

  useEffect(() => {
    if (!autoplay) return;
    const id = window.setTimeout(() => setActive((a) => (a + 1) % stages.length), AUTOPLAY_MS);
    return () => window.clearTimeout(id);
  }, [active, autoplay, stages.length]);

  return (
    <div
      className="mt-10 flex h-[44rem] flex-col gap-3 sm:h-[38rem] lg:h-[32rem] lg:flex-row"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      {stages.map((s, i) => {
        const open = i === active;
        return (
          <motion.div
            key={i}
            initial={reduce ? false : { opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.6, delay: i * 0.1, ease: [0.22, 1, 0.36, 1] }}
            style={{ flexGrow: open ? 5 : 1 }}
            className="relative min-h-0 min-w-0 basis-0 overflow-hidden rounded-[1.75rem] shadow-lg shadow-plum-900/10 ring-1 ring-line transition-[flex-grow] duration-700 ease-[cubic-bezier(.22,1,.36,1)]"
          >
            <img
              src={s.image}
              alt={s.alt}
              width={1000}
              height={753}
              loading="lazy"
              decoding="async"
              className={cn(
                'absolute inset-0 size-full object-cover transition-transform duration-[1200ms] ease-out',
                open ? 'scale-100' : 'scale-125',
              )}
            />
            <span
              aria-hidden="true"
              className={cn(
                'absolute inset-0 transition-colors duration-700',
                open
                  ? 'bg-gradient-to-t from-plum-900/90 via-plum-900/30 to-transparent'
                  : 'bg-plum-900/55',
              )}
            />

            {/* the whole panel opens it; it is a real button for keyboards and screen readers */}
            <button
              type="button"
              aria-expanded={open}
              aria-controls={`age-stage-${i}`}
              onClick={() => setActive(i)}
              onFocus={() => setActive(i)}
              className="absolute inset-0 z-10 cursor-pointer rounded-[1.75rem] outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-aqua-400"
            >
              <span className="sr-only">{s.title}</span>
            </button>

            {/* closed: badge and title (vertical on wide screens) */}
            <div
              aria-hidden="true"
              className={cn(
                'pointer-events-none absolute inset-0 flex items-center gap-3 p-4 transition-opacity duration-300 lg:flex-col lg:justify-end lg:pb-6',
                open ? 'opacity-0' : 'opacity-100 delay-300',
              )}
            >
              <span
                className={cn(
                  'flex size-11 shrink-0 items-center justify-center rounded-2xl shadow-lg',
                  s.tone,
                )}
              >
                {s.icon}
              </span>
              <span className="font-play text-lg font-bold whitespace-nowrap text-white lg:[writing-mode:vertical-rl] lg:rotate-180">
                {s.title}
              </span>
            </div>

            {/* open: the story */}
            <AnimatePresence>
              {open ? (
                <motion.div
                  id={`age-stage-${i}`}
                  key="open"
                  initial={reduce ? false : { opacity: 0, y: 24 }}
                  animate={{ opacity: 1, y: 0, transition: { delay: 0.25, duration: 0.5 } }}
                  exit={{ opacity: 0, transition: { duration: 0.15 } }}
                  className="absolute inset-x-0 bottom-0 z-20 p-5 sm:p-8"
                >
                  <span
                    className={cn(
                      'font-play inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-bold shadow-lg',
                      s.tone,
                    )}
                  >
                    {s.icon}
                    {s.badge}
                  </span>
                  <h3 className="font-play mt-3 text-2xl font-bold text-white sm:text-4xl">
                    {s.title}
                  </h3>
                  <p className="mt-2 max-w-[46ch] text-base leading-relaxed text-plum-50 sm:text-lg">
                    {s.body}
                  </p>
                  <Link
                    href={s.href}
                    className="group/cta mt-4 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-plum-700 shadow-lg transition-colors hover:bg-sun-400 hover:text-plum-900 focus-visible:ring-4 focus-visible:ring-aqua-400 focus-visible:outline-none"
                  >
                    {cta}
                    <Arrow className="size-4 transition-transform group-hover/cta:translate-x-1 rtl:group-hover/cta:-translate-x-1" />
                  </Link>
                </motion.div>
              ) : null}
            </AnimatePresence>

            {/* autoplay progress */}
            {open && autoplay ? (
              <motion.span
                key={`bar-${active}`}
                aria-hidden="true"
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{ duration: AUTOPLAY_MS / 1000, ease: 'linear' }}
                className="absolute inset-x-0 top-0 z-20 h-1 bg-sun-400 ltr:origin-left rtl:origin-right"
              />
            ) : null}
          </motion.div>
        );
      })}
    </div>
  );
}
