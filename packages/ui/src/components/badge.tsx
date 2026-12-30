import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

/** Capsule-shaped tag (the logo's capsule). Used for age groups, fields, statuses. */
export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-3 py-0.5 text-sm font-medium leading-6',
  {
    variants: {
      tone: {
        plum: 'bg-plum-100 text-plum-700',
        blue: 'bg-blue-100 text-blue-700',
        sky: 'bg-sky-200 text-blue-700',
        sun: 'bg-sun-300 text-sun-700',
        neutral: 'bg-line text-ink-soft',
        success: 'bg-success-bg text-success',
        warning: 'bg-warning-bg text-warning',
        danger: 'bg-danger-bg text-danger',
      },
    },
    defaultVariants: { tone: 'plum' },
  },
);

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
