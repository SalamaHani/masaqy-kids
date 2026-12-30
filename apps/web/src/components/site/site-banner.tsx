import type { ReactNode } from 'react';
import { cn } from '@masaqy/ui';
import BackgroundPaths from '@/components/magic/background-paths';
import { TextAnimate } from '@/components/magic/text-animate';
import { TriangleFrame, Wave } from './decor';
import { Stagger, StaggerItem } from './motion';

/**
 * Top banner of pages that are not built from CMS sections (catalog, FAQ):
 * the same gradient, capsules and wave as the CMS page banners, with an optional photo.
 */
export function SiteBanner({
  title,
  lead,
  before,
  children,
  image,
  frame = 'triangle',
}: {
  title: string;
  lead?: ReactNode;
  /** a small line above the title, e.g. a "back" link or the parent program */
  before?: ReactNode;
  /** badges, buttons, facts under the lead */
  children?: ReactNode;
  image?: { src: string; alt: string } | null;
  frame?: 'triangle' | 'rounded';
}) {
  return (
    <section className="full-bleed bg-brand relative isolate overflow-hidden text-white">
      <BackgroundPaths
        className="absolute inset-0 min-h-0 bg-transparent text-white/70"
        count={36}
        interactive
      >
        {null}
      </BackgroundPaths>
      <div
        className={cn(
          'relative mx-auto grid max-w-6xl items-center gap-10 px-4 pt-10 pb-4 sm:px-6 md:pt-14',
          image && 'md:grid-cols-[1.3fr_1fr]',
        )}
      >
        <Stagger>
          {before ? <StaggerItem>{before}</StaggerItem> : null}
          <TextAnimate
            as="h1"
            by="word"
            animation="blurInUp"
            once
            className="font-play text-4xl leading-[1.15] font-extrabold text-balance sm:text-5xl"
          >
            {title}
          </TextAnimate>
          {lead ? (
            <StaggerItem>
              <div className="mt-4 max-w-[60ch] text-lg leading-relaxed text-plum-100">{lead}</div>
            </StaggerItem>
          ) : null}
          {children ? (
            <StaggerItem>
              <div className="mt-6">{children}</div>
            </StaggerItem>
          ) : null}
        </Stagger>
        {image ? (
          <Stagger delay={0.25} className="mx-auto w-full max-w-md">
            <StaggerItem>
              {frame === 'triangle' ? (
                <TriangleFrame className="aspect-square w-full">
                  <img src={image.src} alt={image.alt} className="size-full object-cover" />
                </TriangleFrame>
              ) : (
                <img
                  src={image.src}
                  alt={image.alt}
                  className="aspect-[16/10] w-full rounded-[2rem] object-cover shadow-2xl shadow-violet-800/40 ring-4 ring-white/20"
                />
              )}
            </StaggerItem>
          </Stagger>
        ) : null}
      </div>
      <Wave className="relative text-paper" />
    </section>
  );
}

/** A light-on-dark "back" link for banners. */
export const bannerLinkClass =
  'mb-4 inline-flex items-center gap-1 rounded-full bg-white/10 px-4 py-1.5 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur hover:bg-white/20';
