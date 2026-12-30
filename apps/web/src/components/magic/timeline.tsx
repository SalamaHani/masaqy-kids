'use client';

// Aceternity UI (free licence), listed on 21st.dev. Fetched from
// https://ui.aceternity.com/registry/timeline.json on 2026-12-01.
// Adapted: the demo heading is removed (the page gives its own), logical sides (start/ps) so the
// beam runs on the right in Arabic, brand colors, an optional marker per entry, no dark mode.
import { motion, useScroll, useTransform } from 'motion/react';
import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@masaqy/ui';

export interface TimelineEntry {
  title: string;
  /** small round marker (e.g. an icon) */
  marker?: React.ReactNode;
  content: React.ReactNode;
}

export const Timeline = ({ data, className }: { data: TimelineEntry[]; className?: string }) => {
  const ref = useRef<HTMLOListElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);

  useEffect(() => {
    if (!ref.current) return;
    const measure = () => setHeight(ref.current?.getBoundingClientRect().height ?? 0);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ['start 10%', 'end 50%'],
  });

  const heightTransform = useTransform(scrollYProgress, [0, 1], [0, height]);
  const opacityTransform = useTransform(scrollYProgress, [0, 0.1], [0, 1]);

  return (
    <div className={cn('w-full', className)} ref={containerRef}>
      <ol ref={ref} className="relative mx-auto max-w-6xl pb-10">
        {data.map((item, index) => (
          <li key={index} className="flex justify-start pt-10 md:gap-10 md:pt-24">
            <div className="sticky top-32 z-30 flex max-w-xs flex-col items-center self-start md:w-full md:flex-row lg:max-w-sm">
              <div className="absolute start-3 flex size-10 items-center justify-center rounded-full bg-white shadow-md shadow-plum-900/10">
                {item.marker ?? (
                  <div className="size-4 rounded-full border border-plum-200 bg-plum-100 p-2" />
                )}
              </div>
              <h3 className="font-play hidden text-xl font-bold text-plum-700/80 md:block md:ps-20 md:text-4xl">
                {item.title}
              </h3>
            </div>

            <div className="relative w-full ps-20 pe-4 md:ps-4">
              <h3 className="font-play mb-4 block text-2xl font-bold text-plum-700 md:hidden">
                {item.title}
              </h3>
              {item.content}
            </div>
          </li>
        ))}
        <div
          aria-hidden="true"
          style={{ height: `${height}px` }}
          className="absolute start-8 top-0 w-[2px] overflow-hidden bg-[linear-gradient(to_bottom,var(--tw-gradient-stops))] from-transparent from-[0%] via-plum-100 to-transparent to-[99%] [mask-image:linear-gradient(to_bottom,transparent_0%,black_10%,black_90%,transparent_100%)]"
        >
          <motion.div
            style={{ height: heightTransform, opacity: opacityTransform }}
            className="absolute inset-x-0 top-0 w-[2px] rounded-full bg-gradient-to-t from-plum-600 from-[0%] via-aqua-500 via-[10%] to-transparent"
          />
        </div>
      </ol>
    </div>
  );
};
