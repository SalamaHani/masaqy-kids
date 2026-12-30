// Magic UI (MIT), listed on 21st.dev. Fetched from https://magicui.design/r/bento-grid.json on 2026-12-01.
// Adapted: lucide arrow (mirrors in RTL) and a plain link instead of @radix-ui/react-icons and the
// shadcn Button; brand colors instead of neutral; the CTA is optional (a card can be just a statement).
import Link from 'next/link';
import { type ComponentPropsWithoutRef, type ElementType, type ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@masaqy/ui';

interface BentoGridProps extends ComponentPropsWithoutRef<'div'> {
  children: ReactNode;
  className?: string;
}

interface BentoCardProps extends ComponentPropsWithoutRef<'div'> {
  name: string;
  className?: string;
  background?: ReactNode;
  Icon: ElementType;
  description?: string;
  href?: string;
  cta?: string;
  /** light text, for cards with a photo background */
  dark?: boolean;
}

const BentoGrid = ({ children, className, ...props }: BentoGridProps) => {
  return (
    <div className={cn('grid w-full auto-rows-[20rem] grid-cols-3 gap-4', className)} {...props}>
      {children}
    </div>
  );
};

const BentoCard = ({
  name,
  className,
  background,
  Icon,
  description,
  href,
  cta,
  dark,
  ...props
}: BentoCardProps) => (
  <div
    className={cn(
      'group relative col-span-3 flex flex-col justify-end overflow-hidden rounded-[2rem]',
      'transform-gpu bg-white [box-shadow:0_0_0_1px_rgba(36,26,51,.06),0_2px_4px_rgba(36,26,51,.05),0_12px_24px_rgba(36,26,51,.06)]',
      className,
    )}
    {...props}
  >
    <div className="absolute inset-0">{background}</div>
    <div className="relative p-6">
      <div
        className={cn(
          'pointer-events-none z-10 flex transform-gpu flex-col gap-1 transition-all duration-300',
          href && 'lg:group-hover:-translate-y-10',
        )}
      >
        <Icon
          aria-hidden="true"
          className={cn(
            'size-12 origin-[inline-start] transform-gpu transition-all duration-300 ease-in-out group-hover:scale-75',
            dark ? 'text-white' : 'text-plum-600',
          )}
        />
        <h3 className={cn('font-play text-2xl font-bold', dark ? 'text-white' : 'text-ink')}>
          {name}
        </h3>
        {description ? (
          <p className={cn('max-w-lg', dark ? 'text-white/85' : 'text-ink-soft')}>{description}</p>
        ) : null}
      </div>
      {href && cta ? (
        <div className="pointer-events-none flex w-full transform-gpu items-center pt-2 transition-all duration-300 lg:absolute lg:bottom-0 lg:translate-y-10 lg:p-6 lg:opacity-0 lg:group-hover:translate-y-0 lg:group-hover:opacity-100 lg:start-0">
          <Link
            href={href}
            className={cn(
              'pointer-events-auto inline-flex items-center gap-2 font-semibold',
              dark ? 'text-white' : 'text-plum-600',
            )}
          >
            {cta}
            <ArrowLeft aria-hidden="true" className="size-4 ltr:rotate-180" />
          </Link>
        </div>
      ) : null}
    </div>
    <div className="pointer-events-none absolute inset-0 transform-gpu transition-all duration-300 group-hover:bg-plum-900/[.03]" />
  </div>
);

export { BentoCard, BentoGrid };
