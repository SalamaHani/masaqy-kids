import { cva, type VariantProps } from 'class-variance-authority';
import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export const cardVariants = cva('rounded-card bg-white', {
  variants: {
    tone: {
      /** default: a quiet outline, no shadow */
      plain: 'border border-line',
      /** tinted panel for grouping, no border */
      tinted: 'bg-plum-50',
      /** the brand band: plum background with white text */
      brand: 'bg-plum-600 text-white',
      /** kids cards: a thick border in the brand blue */
      play: 'border-[3px] border-sky-300',
    },
    padding: {
      none: '',
      sm: 'p-4',
      md: 'p-6',
      lg: 'p-8',
    },
  },
  defaultVariants: { tone: 'plain', padding: 'md' },
});

export type CardProps = HTMLAttributes<HTMLDivElement> & VariantProps<typeof cardVariants>;

export function Card({ className, tone, padding, ...props }: CardProps) {
  return <div className={cn(cardVariants({ tone, padding }), className)} {...props} />;
}
