import { cn } from '../lib/cn';

export interface ProgressProps {
  /** 0–100 */
  value: number;
  /** accessible name, e.g. "Course progress" */
  label: string;
  /** "play" is the thick kids version */
  variant?: 'default' | 'play';
  className?: string;
}

/**
 * Progress bar. It fills from the reading start, so it runs right-to-left in Arabic.
 * Reports only the child's own progress; never use it to rank children.
 */
export function Progress({ value, label, variant = 'default', className }: ProgressProps) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cn(
        'w-full overflow-hidden rounded-full',
        variant === 'play' ? 'h-5 bg-sky-200' : 'h-2 bg-line',
        className,
      )}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-500 ease-out',
          variant === 'play' ? 'bg-blue-500' : 'bg-plum-600',
        )}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
