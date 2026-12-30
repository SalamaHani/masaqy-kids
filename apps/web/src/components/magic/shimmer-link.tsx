// A link that looks like Magic UI's Shimmer Button (shimmer-button.tsx, MIT, via 21st.dev).
// Same layers and CSS variables; renders next/link so navigation stays a real link
// (a <button> inside an <a> would be invalid and confusing for screen readers).
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@masaqy/ui';

export function ShimmerLink({
  href,
  children,
  className,
  external,
  shimmerColor = '#ffffff',
  shimmerSize = '0.06em',
  shimmerDuration = '3s',
  borderRadius = '999px',
  background = 'linear-gradient(135deg, var(--mk-plum-600), var(--mk-violet-600))',
}: {
  href: string;
  children: ReactNode;
  className?: string;
  external?: boolean;
  shimmerColor?: string;
  shimmerSize?: string;
  shimmerDuration?: string;
  borderRadius?: string;
  background?: string;
}) {
  const style = {
    '--spread': '90deg',
    '--shimmer-color': shimmerColor,
    '--radius': borderRadius,
    '--speed': shimmerDuration,
    '--cut': shimmerSize,
    '--bg': background,
  } as CSSProperties;
  const cls = cn(
    'group relative z-0 inline-flex h-14 cursor-pointer items-center justify-center gap-2 overflow-hidden [border-radius:var(--radius)] border border-white/10 px-8 text-lg font-semibold whitespace-nowrap text-white [background:var(--bg)]',
    'transform-gpu transition-transform duration-300 ease-in-out hover:-translate-y-0.5 active:translate-y-px',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plum-600',
    className,
  );
  const inner = (
    <>
      <span
        aria-hidden="true"
        className="@container-[size] absolute inset-0 -z-30 overflow-visible blur-[2px]"
      >
        <span className="animate-shimmer-slide absolute inset-0 aspect-[1] h-[100cqh] rounded-none [mask:none]">
          <span className="animate-spin-around absolute -inset-full w-auto [translate:0_0] rotate-0 [background:conic-gradient(from_calc(270deg-(var(--spread)*0.5)),transparent_0,var(--shimmer-color)_var(--spread),transparent_var(--spread))]" />
        </span>
      </span>
      {children}
      <span
        aria-hidden="true"
        className="absolute inset-0 size-full rounded-2xl shadow-[inset_0_-8px_10px_#ffffff1f] transition-all duration-300 group-hover:shadow-[inset_0_-6px_10px_#ffffff3f]"
      />
      <span
        aria-hidden="true"
        className="absolute inset-(--cut) -z-20 [border-radius:var(--radius)] [background:var(--bg)]"
      />
    </>
  );
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls} style={style}>
      {inner}
    </a>
  ) : (
    <Link href={href} className={cls} style={style}>
      {inner}
    </Link>
  );
}
