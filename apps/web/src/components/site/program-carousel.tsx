'use client';

import { Children, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@masaqy/ui';

/**
 * Swipeable card carousel (after the "cards carousel" pattern on 21st.dev): native scroll with
 * snap points, so touch, trackpad and keyboard all work, plus arrows and a progress bar.
 * The cards themselves are server-rendered and passed in as children.
 */
export function ProgramCarousel({
  children,
  dir,
  prevLabel,
  nextLabel,
}: {
  children: ReactNode;
  dir: 'rtl' | 'ltr';
  prevLabel: string;
  nextLabel: string;
}) {
  const track = useRef<HTMLUListElement>(null);
  const [progress, setProgress] = useState(0);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);
  const reduce = useReducedMotion();
  const items = Children.toArray(children);

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    // scrollLeft runs negative in right-to-left layouts
    const pos = Math.abs(el.scrollLeft);
    setProgress(max > 0 ? pos / max : 1);
    setAtStart(pos < 4);
    setAtEnd(pos > max - 4);
  }, []);

  useEffect(() => {
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);

  const step = (forward: boolean) => {
    const el = track.current;
    if (!el) return;
    const card = el.querySelector('li');
    const width = card ? card.getBoundingClientRect().width + 24 : el.clientWidth * 0.8;
    const sign = (forward ? 1 : -1) * (dir === 'rtl' ? -1 : 1);
    el.scrollBy({ left: sign * width, behavior: reduce ? 'auto' : 'smooth' });
  };

  const Prev = dir === 'rtl' ? ChevronRight : ChevronLeft;
  const Next = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const arrow =
    'flex size-12 items-center justify-center rounded-full bg-white text-plum-700 shadow-lg shadow-plum-900/10 ring-1 ring-line transition-all hover:bg-plum-700 hover:text-white disabled:pointer-events-none disabled:opacity-35 focus-visible:ring-4 focus-visible:ring-aqua-400 focus-visible:outline-none';

  return (
    <div className="mt-10">
      <ul
        ref={track}
        onScroll={measure}
        className="-mx-4 flex snap-x snap-mandatory gap-6 overflow-x-auto scroll-smooth px-4 pt-2 pb-6 [scrollbar-width:none] sm:-mx-6 sm:px-6 [&::-webkit-scrollbar]:hidden"
      >
        {items.map((child, i) => (
          <motion.li
            key={i}
            initial={reduce ? false : { opacity: 0, x: dir === 'rtl' ? -40 : 40 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.6, delay: Math.min(i, 3) * 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="flex w-[82%] shrink-0 snap-start sm:w-[calc(50%-12px)] lg:w-[calc(33.333%-16px)]"
          >
            {child}
          </motion.li>
        ))}
      </ul>

      <div className="mt-2 flex items-center gap-4">
        <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-plum-100">
          <span
            className="absolute inset-y-0 start-0 rounded-full bg-gradient-to-r from-plum-600 to-aqua-500 transition-[width] duration-300 rtl:bg-gradient-to-l"
            style={{ width: `${Math.max(12, progress * 100)}%` }}
          />
        </div>
        <button
          type="button"
          aria-label={prevLabel}
          onClick={() => step(false)}
          disabled={atStart}
          className={cn(arrow)}
        >
          <Prev aria-hidden="true" className="size-5" />
        </button>
        <button
          type="button"
          aria-label={nextLabel}
          onClick={() => step(true)}
          disabled={atEnd}
          className={cn(arrow)}
        >
          <Next aria-hidden="true" className="size-5" />
        </button>
      </div>
    </div>
  );
}
