import Link from 'next/link';
import { ArrowLeft, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { buttonVariants, cn } from '@masaqy/ui';
import { BlurFade } from '@/components/magic/blur-fade';
import { ShimmerLink } from '@/components/magic/shimmer-link';
import { TextAnimate } from '@/components/magic/text-animate';
import type { Locale } from '@/lib/i18n';
import { IMAGES, type ImageKey } from '@/lib/imagery';
import { AutoSlider } from './auto-slider';

export interface HeroSlide {
  /** short name for the dot */
  label: string;
  eyebrow?: string;
  title: string;
  body?: string;
  primary?: { href: string; label: string; external?: boolean };
  secondary?: { href: string; label: string; external?: boolean };
  image: ImageKey;
  /** a photo uploaded in the admin replaces the default one */
  mediaSrc?: string;
}

/**
 * The home hero as a slider that keeps moving, built like the INVEX hero: every slide is a photo
 * from edge to edge with the copy over it at the reading edge. The photos keep their people on
 * the left and a calm right half, which is where Arabic copy sits; in English the photos are
 * mirrored so the copy (on the left) still has the calm side. A brand-coloured scrim, strongest
 * behind the copy, keeps the words readable on any photo.
 */
export function HeroSlider({
  slides,
  lang,
  pauseLabel,
  playLabel,
}: {
  slides: HeroSlide[];
  lang: Locale;
  pauseLabel: string;
  playLabel: string;
}) {
  const copy = (slide: HeroSlide, index: number): ReactNode => {
    const first = index === 0;
    return (
      <div className="mx-auto flex h-full max-w-7xl flex-col justify-center px-4 sm:px-6">
        <div className="flex max-w-2xl flex-col items-start py-16 pb-24 text-start lg:max-w-[38rem] lg:py-12 lg:pb-20">
          {slide.eyebrow ? (
            <BlurFade delay={first ? 0.05 : 0}>
              <p className="inline-flex items-center gap-2 rounded-full bg-white/12 px-4 py-1.5 text-sm font-semibold text-white ring-1 ring-white/25 backdrop-blur">
                <Sparkles aria-hidden="true" className="size-4 text-sun-300" />
                {slide.eyebrow}
              </p>
            </BlurFade>
          ) : null}
          {first ? (
            // the page's h1 sits outside the slider (below), because hidden slides leave the
            // accessibility tree; this is its animated, visual copy
            <TextAnimate
              as="p"
              aria-hidden="true"
              by="word"
              animation="blurInUp"
              once
              className="font-play mt-6 text-[2.4rem] leading-[1.15] font-extrabold text-balance text-white sm:text-6xl lg:text-[4rem]"
            >
              {slide.title}
            </TextAnimate>
          ) : (
            <h2 className="font-play mt-6 text-[2.2rem] leading-[1.2] font-extrabold text-balance text-white sm:text-5xl lg:text-[3.4rem]">
              {slide.title}
            </h2>
          )}
          {slide.body ? (
            <BlurFade delay={first ? 0.35 : 0}>
              <p className="mt-5 max-w-xl text-base leading-[1.9] text-white/85 sm:text-lg">
                {slide.body}
              </p>
            </BlurFade>
          ) : null}
          {slide.primary || slide.secondary ? (
            <BlurFade delay={first ? 0.5 : 0}>
              <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
                {slide.primary ? (
                  <ShimmerLink
                    href={slide.primary.href}
                    external={slide.primary.external}
                    background="#ffffff"
                    shimmerColor="#7e2a86"
                    className="text-plum-700 shadow-xl shadow-violet-900/30"
                  >
                    {slide.primary.label}
                    <ArrowLeft aria-hidden="true" className="size-5 ltr:rotate-180" />
                  </ShimmerLink>
                ) : null}
                {slide.secondary ? (
                  <Link
                    href={slide.secondary.href}
                    className={cn(
                      buttonVariants({ intent: 'outline', size: 'lg' }),
                      'border-white/60 bg-white/10 text-white backdrop-blur hover:border-white hover:bg-white/20 hover:text-white',
                    )}
                  >
                    {slide.secondary.label}
                  </Link>
                ) : null}
              </div>
            </BlurFade>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <section className="full-bleed relative flex flex-col overflow-hidden bg-violet-800 text-white lg:min-h-[calc(100svh-4.5rem)]">
      {/* always in the accessibility tree, whichever slide is showing */}
      {slides[0] ? <h1 className="sr-only">{slides[0].title}</h1> : null}
      <AutoSlider
        className="flex flex-1 flex-col"
        slidesClassName="flex-1 items-stretch"
        controlsClassName="absolute inset-x-0 bottom-5 z-10"
        pauseLabel={pauseLabel}
        playLabel={playLabel}
        labels={slides.map((s) => s.label)}
        backgrounds={slides.map((slide, index) => {
          const image = IMAGES[slide.image];
          return (
            <div
              key={slide.label}
              className={cn('absolute inset-0', !slide.mediaSrc && lang === 'en' && '-scale-x-100')}
            >
              <img
                src={slide.mediaSrc ?? image.src}
                alt=""
                width={image.width}
                height={image.height}
                loading={index === 0 ? 'eager' : 'lazy'}
                fetchPriority={index === 0 ? 'high' : undefined}
                decoding="async"
                className="size-full object-cover object-[25%_50%] lg:object-center"
              />
            </div>
          );
        })}
        overlay={
          <>
            {/* the scrim: brand violet behind the copy, clearing towards the far edge, and a floor shade */}
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 bg-gradient-to-l from-violet-800/95 via-violet-800/70 to-plum-600/10 ltr:bg-gradient-to-r"
            />
            <div aria-hidden="true" className="absolute inset-0 -z-10 bg-violet-800/45 lg:hidden" />
            <div
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 -z-10 h-40 bg-gradient-to-t from-violet-800/70 to-transparent"
            />
          </>
        }
        slides={slides.map((slide, index) => (
          <div key={slide.label} className="h-full">
            {copy(slide, index)}
          </div>
        ))}
      />
    </section>
  );
}
