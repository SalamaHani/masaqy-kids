import { cva, type VariantProps } from 'class-variance-authority';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../lib/cn';

export const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 whitespace-nowrap select-none',
    'rounded-control font-semibold transition-colors duration-150',
    'disabled:pointer-events-none disabled:opacity-50',
    '[&_svg]:size-[1.15em] [&_svg]:shrink-0 rtl:[&_svg.flip-rtl]:-scale-x-100',
  ],
  {
    variants: {
      intent: {
        /** main action on a page: plum */
        primary: 'bg-plum-600 text-white hover:bg-plum-700',
        /** learning / play actions: blue */
        action: 'bg-blue-500 text-white hover:bg-blue-600',
        soft: 'bg-plum-50 text-plum-700 hover:bg-plum-100',
        outline:
          'border-2 border-line-strong bg-white text-ink hover:border-plum-600 hover:text-plum-700',
        ghost: 'text-ink-soft hover:bg-plum-50 hover:text-plum-700',
        danger: 'bg-danger text-white hover:brightness-95',
      },
      size: {
        sm: 'h-9 px-4 text-sm',
        md: 'h-control px-6',
        lg: 'h-14 px-8 text-lg',
        icon: 'size-control p-0',
      },
    },
    defaultVariants: { intent: 'primary', size: 'md' },
  },
);

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants>;

export function Button({ className, intent, size, type = 'button', ...props }: ButtonProps) {
  return (
    <button type={type} className={cn(buttonVariants({ intent, size }), className)} {...props} />
  );
}
