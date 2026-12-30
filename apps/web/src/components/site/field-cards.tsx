'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowUpLeft, ArrowUpRight } from 'lucide-react';
import { cn } from '@masaqy/ui';

/**
 * "Focus cards" (after Aceternity UI's pattern on 21st.dev): photo tiles where the hovered one
 * sharpens and lifts while the rest soften, so the eye lands on one field at a time.
 */
export interface FieldCard {
  title: string;
  href: string | null;
  image: string;
  alt: string;
  icon: ReactNode;
  tone: string;
}

export function FieldCards({ items, dir }: { items: FieldCard[]; dir: 'rtl' | 'ltr' }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const reduce = useReducedMotion();
  const Arrow = dir === 'rtl' ? ArrowUpLeft : ArrowUpRight;

  return (
    <ul className="relative mt-10 grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
      {items.map((item, i) => {
        const dimmed = hovered !== null && hovered !== i;
        const body = (
          <>
            <img
              src={item.image}
              alt={item.alt}
              width={880}
              height={1168}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover transition-transform duration-[900ms] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-110"
            />
            {/* legibility gradient, deeper on hover */}
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-plum-900/90 via-plum-900/25 to-transparent transition-opacity duration-500 group-hover:from-plum-900/95"
            />
            {/* light sweep across the photo on hover */}
            <span
              aria-hidden="true"
              className="absolute inset-y-0 -start-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent opacity-0 transition-all duration-700 group-hover:start-[120%] group-hover:opacity-100"
            />
            <span
              aria-hidden="true"
              className="font-play absolute top-3 start-3 rounded-full bg-white/85 px-2.5 py-0.5 text-xs font-bold text-plum-700 backdrop-blur sm:top-4 sm:start-4"
            >
              {String(i + 1).padStart(2, '0')}
            </span>
            {item.href ? (
              <span
                aria-hidden="true"
                className="absolute top-3 end-3 flex size-9 translate-y-2 items-center justify-center rounded-full bg-sun-400 text-plum-900 opacity-0 shadow-lg transition-all duration-500 group-hover:translate-y-0 group-hover:opacity-100 group-focus-visible:translate-y-0 group-focus-visible:opacity-100 sm:top-4 sm:end-4"
              >
                <Arrow className="size-5" />
              </span>
            ) : null}
            <span className="absolute inset-x-0 bottom-0 p-3 sm:p-5">
              <span
                aria-hidden="true"
                className={cn(
                  'mb-2 flex size-10 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg shadow-plum-900/30 ring-1 ring-white/30 transition-transform duration-500 group-hover:-translate-y-1 group-hover:rotate-[-8deg] sm:mb-3 sm:size-12',
                  item.tone,
                )}
              >
                {item.icon}
              </span>
              <span className="font-play block text-base leading-snug font-bold text-white sm:text-xl">
                {item.title}
              </span>
              <span
                aria-hidden="true"
                className="mt-2 block h-1 w-8 rounded-full bg-sun-400 transition-all duration-500 group-hover:w-16"
              />
            </span>
          </>
        );
        const shell =
          'group relative block aspect-[3/4] overflow-hidden rounded-[1.5rem] bg-plum-100 shadow-md shadow-plum-900/10 ring-1 ring-line outline-none sm:rounded-[1.75rem] focus-visible:ring-4 focus-visible:ring-aqua-400';
        return (
          <motion.li
            key={i}
            initial={reduce ? false : { opacity: 0, y: 40, scale: 0.94 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, margin: '-60px' }}
            transition={{ duration: 0.7, delay: (i % 4) * 0.08, ease: [0.22, 1, 0.36, 1] }}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            className={cn('relative', hovered === i && 'z-10')}
          >
            <div
              className={cn(
                'transition-[filter,scale,translate,opacity] duration-500 ease-out',
                dimmed && 'scale-[0.97] opacity-70 blur-[2px]',
                hovered === i && '-translate-y-1.5',
              )}
            >
              {item.href ? (
                <Link href={item.href} className={shell}>
                  {body}
                </Link>
              ) : (
                <div className={shell}>{body}</div>
              )}
            </div>
          </motion.li>
        );
      })}
    </ul>
  );
}
