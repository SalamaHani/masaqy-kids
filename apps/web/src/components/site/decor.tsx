import { useId, type ReactNode } from 'react';
import { cn } from '@masaqy/ui';

/**
 * Brochure motifs: the wave edge between bands, the logo's rounded "7" triangle as a photo
 * frame, and the diagonal capsule streaks. All decorative: hidden from assistive technology.
 */

/** A soft wave that closes a coloured band. `flip` puts it on the top edge. */
export function Wave({
  className,
  fill = 'currentColor',
  flip,
}: {
  className?: string;
  fill?: string;
  flip?: boolean;
}) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 1440 120"
      preserveAspectRatio="none"
      className={cn('block h-12 w-full sm:h-20', flip && 'rotate-180', className)}
    >
      <path
        fill={fill}
        d="M0 64c120-34 270-58 450-40 190 19 300 70 500 72 170 2 330-42 490-70v94H0z"
      />
    </svg>
  );
}

/** Photo inside the logo's rounded triangle (wide top, point at the bottom), with an aqua rim. */
export function TriangleFrame({
  children,
  className,
  rim = true,
}: {
  children: ReactNode;
  className?: string;
  rim?: boolean;
}) {
  const id = useId().replace(/:/g, '');
  const d =
    'M0.09,0.03 C0.02,0.03 -0.02,0.1 0.02,0.17 L0.43,0.93 C0.46,0.99 0.54,0.99 0.57,0.93 L0.98,0.17 C1.02,0.1 0.98,0.03 0.91,0.03 Z';
  return (
    <div className={cn('relative', className)}>
      <svg aria-hidden="true" width="0" height="0" className="absolute">
        <defs>
          <clipPath id={`tri-${id}`} clipPathUnits="objectBoundingBox">
            <path d={d} />
          </clipPath>
        </defs>
      </svg>
      {rim ? (
        <svg
          aria-hidden="true"
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
          className="absolute -inset-2 size-[calc(100%+1rem)]"
        >
          <path
            d={d}
            fill="none"
            stroke="var(--mk-aqua-400)"
            strokeWidth="0.012"
            vectorEffect="non-scaling-stroke"
            style={{ strokeWidth: 6 }}
          />
        </svg>
      ) : null}
      <div style={{ clipPath: `url(#tri-${id})` }} className="size-full">
        {children}
      </div>
    </div>
  );
}

const STREAKS = [
  { cls: 'top-[12%] start-[6%] w-40', color: 'from-aqua-400 to-sky-300', delay: '0s' },
  { cls: 'top-[30%] end-[4%] w-56', color: 'from-plum-200 to-white/0', delay: '-3s' },
  { cls: 'bottom-[22%] start-[38%] w-32', color: 'from-sky-300 to-white/0', delay: '-6s' },
  { cls: 'bottom-[8%] end-[22%] w-48', color: 'from-plum-500 to-plum-200', delay: '-1.5s' },
];

/** The brochure's diagonal capsule bars, drifting slowly over a coloured band. */
export function CapsuleStreaks({ className, subtle }: { className?: string; subtle?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={cn('pointer-events-none absolute inset-0 overflow-hidden', className)}
    >
      {STREAKS.map((s, i) => (
        <span
          key={i}
          style={{ animationDelay: s.delay }}
          className={cn(
            'animate-drift absolute h-5 rounded-full bg-gradient-to-r sm:h-7',
            s.cls,
            s.color,
            subtle ? 'opacity-25' : 'opacity-60',
          )}
        />
      ))}
    </div>
  );
}

/** Section title used across the site: big rounded display type, optional short lead. */
export function SectionTitle({
  title,
  lead,
  as: Tag = 'h2',
  invert,
  center,
  className,
}: {
  title: ReactNode;
  lead?: ReactNode;
  as?: 'h1' | 'h2';
  invert?: boolean;
  center?: boolean;
  className?: string;
}) {
  return (
    <div className={cn(center && 'mx-auto text-center', 'max-w-3xl', className)}>
      <Tag
        className={cn(
          'font-play font-bold leading-[1.15] text-balance',
          Tag === 'h1' ? 'text-4xl sm:text-5xl lg:text-6xl' : 'text-3xl sm:text-4xl',
          invert ? 'text-white' : 'text-plum-700',
        )}
      >
        {title}
      </Tag>
      {lead ? (
        <p
          className={cn(
            'mt-4 text-lg leading-relaxed',
            invert ? 'text-plum-100' : 'text-ink-soft',
            center && 'mx-auto',
            'max-w-[62ch]',
          )}
        >
          {lead}
        </p>
      ) : null}
    </div>
  );
}
