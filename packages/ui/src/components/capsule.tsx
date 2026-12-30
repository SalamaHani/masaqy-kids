import { useId } from 'react';
import { cn } from '../lib/cn';

export interface CapsuleProps {
  className?: string;
  /** solid = flat blue; glow = the logo's blue → sky gradient */
  tone?: 'solid' | 'glow' | 'plum';
}

/**
 * The brand motif: the logo's capsule, tilted −30°.
 * Decorative only (aria-hidden). Use it once per view, as the one memorable element.
 */
export function Capsule({ className, tone = 'glow' }: CapsuleProps) {
  const gradientId = useId();
  const fill =
    tone === 'glow'
      ? `url(#${gradientId})`
      : tone === 'plum'
        ? 'var(--mk-plum-600)'
        : 'var(--mk-blue-500)';

  return (
    <svg
      viewBox="0 0 200 120"
      aria-hidden="true"
      focusable="false"
      className={cn('pointer-events-none', className)}
    >
      <defs>
        {/* runs along the capsule's length (before rotation), like the logo */}
        <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0.4" stopColor="var(--mk-blue-500)" />
          <stop offset="0.75" stopColor="var(--mk-sky-300)" />
        </linearGradient>
      </defs>
      <rect
        x="20"
        y="35"
        width="160"
        height="50"
        rx="25"
        transform="rotate(-30 100 60)"
        fill={fill}
      />
    </svg>
  );
}
