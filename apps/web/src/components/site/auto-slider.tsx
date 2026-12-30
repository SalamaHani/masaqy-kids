'use client';

// The INVEX website auto-slider (Desktop/INVEX/src/components/ui/auto-slider.tsx), copied 2026-12-03;
// only change: the pause/play labels are passed in, so they can be Arabic.
import { Pause, Play } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { cn } from '@masaqy/ui';

/**
 * A slider that keeps moving: one slide at a time, cross-fading every few
 * seconds, round and round (client request: «إبقاء السلايدر متحركًا دائمًا»).
 * Dots jump to a slide; a pause button is there for whoever needs the motion
 * to stop (WCAG 2.2.2), and the timer rests while the tab is hidden.
 *
 * Slides are stacked in one grid cell, so the slider is as tall as its
 * tallest slide and nothing jumps. `backgrounds`, when given, fill the
 * slider behind everything and cross-fade with their slides; `overlay`
 * sits between the backgrounds and the slides (a scrim, say).
 */
export function AutoSlider({
  slides,
  backgrounds,
  overlay,
  labels,
  interval = 6500,
  className,
  slidesClassName,
  controlsClassName,
  tone = 'light',
  pauseLabel = 'Pause',
  playLabel = 'Play',
}: {
  slides: ReactNode[];
  backgrounds?: ReactNode[];
  overlay?: ReactNode;
  /** One short name per slide, for the dots. */
  labels: string[];
  interval?: number;
  className?: string;
  slidesClassName?: string;
  controlsClassName?: string;
  /** Dots for a dark picture (light) or a plain surface (dark). */
  tone?: 'light' | 'dark';
  pauseLabel?: string;
  playLabel?: string;
}) {
  const count = slides.length;
  const [active, setActive] = useState(0);
  const [paused, setPaused] = useState(false);
  // Only the first background loads with the page; the others join a moment
  // later, so on a phone they do not compete with the first picture.
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setWarm(true), 2500);
    return () => window.clearTimeout(timer);
  }, []);

  const next = useCallback(() => setActive((current) => (current + 1) % count), [count]);

  useEffect(() => {
    if (paused || count < 2) return;
    let timer: number | undefined;
    const start = () => {
      window.clearInterval(timer);
      if (!document.hidden) timer = window.setInterval(next, interval);
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', start);
    };
  }, [paused, count, interval, next, active]);

  return (
    <div className={cn('relative isolate', className)} aria-roledescription="carousel">
      {backgrounds ? (
        <div className="absolute inset-0 -z-20" aria-hidden="true">
          {backgrounds.map((background, index) => (
            <div
              key={index}
              className={cn(
                'absolute inset-0 transition-opacity duration-1000 ease-out motion-reduce:transition-none',
                index === active ? 'opacity-100' : 'opacity-0',
              )}
            >
              {index === 0 || warm || index === active ? background : null}
            </div>
          ))}
        </div>
      ) : null}
      {overlay}

      <div className={cn('grid', slidesClassName)} aria-live={paused ? 'polite' : 'off'}>
        {slides.map((slide, index) => (
          <div
            key={index}
            role="group"
            aria-roledescription="slide"
            aria-label={`${index + 1} / ${count}: ${labels[index] ?? ''}`}
            aria-hidden={index !== active}
            inert={index !== active}
            className={cn(
              '[grid-area:1/1] transition-[opacity,translate] duration-700 ease-out motion-reduce:transition-none',
              index === active
                ? 'translate-y-0 opacity-100'
                : 'pointer-events-none translate-y-3 opacity-0',
            )}
          >
            {slide}
          </div>
        ))}
      </div>

      {count > 1 ? (
        <div className={cn('flex items-center justify-center gap-3', controlsClassName)}>
          <div className="flex items-center" role="tablist">
            {labels.map((label, index) => (
              // A 44px touch target around a small pill: easy to hit on a phone.
              <button
                key={index}
                type="button"
                role="tab"
                aria-selected={index === active}
                aria-label={label}
                onClick={() => setActive(index)}
                className="group/dot grid h-11 min-w-7 place-items-center px-1"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'block h-2 rounded-full transition-all duration-500',
                    index === active ? 'w-8' : 'w-2',
                    tone === 'light'
                      ? index === active
                        ? 'bg-white'
                        : 'bg-white/45 group-hover/dot:bg-white/75'
                      : index === active
                        ? 'bg-primary'
                        : 'bg-primary/25 group-hover/dot:bg-primary/50',
                  )}
                />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setPaused((value) => !value)}
            aria-label={paused ? playLabel : pauseLabel}
            aria-pressed={paused}
            className={cn(
              'grid size-10 place-items-center rounded-full transition-colors [&_svg]:size-4',
              tone === 'light'
                ? 'bg-white/15 text-white hover:bg-white/30'
                : 'bg-primary/10 text-primary hover:bg-primary/20',
            )}
          >
            {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
          </button>
        </div>
      ) : null}
    </div>
  );
}
