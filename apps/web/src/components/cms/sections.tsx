import Link from 'next/link';
import { Fragment, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Baby,
  BookOpen,
  Globe2,
  Laptop,
  Users,
  Bot,
  BrainCircuit,
  Code2,
  Eye,
  FlaskConical,
  Gamepad2,
  HardHat,
  Layers,
  Lightbulb,
  Network,
  Orbit,
  PencilRuler,
  Presentation,
  Rocket,
  Route,
  School,
  Sparkles,
  Target,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import {
  AGE_GROUPS,
  INTERESTS,
  type CardsContent,
  type CmsLink,
  type CmsPage,
  type CmsSection,
  type CtaContent,
  type HeroContent,
  type TextContent,
} from '@masaqy/contracts';
import { buttonVariants, cn } from '@masaqy/ui';
import BackgroundPaths from '@/components/magic/background-paths';
import { BlurFade } from '@/components/magic/blur-fade';
import { BorderBeam } from '@/components/magic/border-beam';
import { DotPattern } from '@/components/magic/dot-pattern';
import { MagicCard } from '@/components/magic/magic-card';
import { NumberTicker } from '@/components/magic/number-ticker';
import { ShimmerLink } from '@/components/magic/shimmer-link';
import { ShineBorder } from '@/components/magic/shine-border';
import { TextAnimate } from '@/components/magic/text-animate';
import { SectionTitle, TriangleFrame, Wave } from '@/components/site/decor';
import { AgeAccordion } from '@/components/site/age-accordion';
import { FieldCards } from '@/components/site/field-cards';
import { JourneySteps } from '@/components/site/journey-steps';
import { HeroSlider, type HeroSlide } from '@/components/site/hero-slider';
import { cmsHref, tr } from '@/lib/cms';
import { getDictionary, type Locale } from '@/lib/i18n';
import {
  ABOUT_IMAGES,
  ENGLISH_IMAGE,
  AGE_IMAGES,
  FIELD_IMAGES,
  IMAGES,
  JOURNEY_IMAGES,
  PAGE_IMAGES,
  type ImageKey,
} from '@/lib/imagery';

type Media = NonNullable<CmsPage['media']>;
/** Copy for the home slider's own slide and controls (from the dictionary). */
export interface SliderTexts {
  pause: string;
  play: string;
  programsLabel: string;
  programsTitle: string;
  programsBody: string;
  programsCta: string;
}
type Ctx = {
  lang: Locale;
  media: Media;
  pageKey: string;
  badge?: string;
  slider?: SliderTexts;
  slideSections?: CmsSection[];
};

/**
 * Plain text from the CMS: blank lines separate paragraphs, "- " lines become a list.
 * Rendered as React text nodes only, so admin content can never inject HTML.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks = text
    .split(/\n\s*\n/)
    .map((b) => b.trim())
    .filter(Boolean);
  return (
    <div className={cn('space-y-4', className)}>
      {blocks.map((block, i) => {
        const lines = block.split('\n');
        if (lines.every((l) => l.trim().startsWith('- '))) {
          return (
            <ul key={i} className="list-disc space-y-1 ps-6">
              {lines.map((l, j) => (
                <li key={j}>{l.trim().slice(2)}</li>
              ))}
            </ul>
          );
        }
        return <p key={i}>{block}</p>;
      })}
    </div>
  );
}

/** Main call to action: Magic UI shimmer on white (on the dark bands) or on the brand gradient. */
function CtaLink({ link, lang, onDark }: { link: CmsLink; lang: Locale; onDark?: boolean }) {
  const { href, external } = cmsHref(link.href, lang);
  return (
    <ShimmerLink
      href={href}
      external={external}
      background={onDark ? '#ffffff' : undefined}
      shimmerColor={onDark ? '#7e2a86' : '#ffffff'}
      className={onDark ? 'text-plum-700' : undefined}
    >
      {tr(link.label, lang)}
    </ShimmerLink>
  );
}

/** Secondary call to action on a dark band: a white outline pill. */
function GhostLink({ link, lang }: { link: CmsLink; lang: Locale }) {
  const { href, external } = cmsHref(link.href, lang);
  const className = cn(
    buttonVariants({ intent: 'outline', size: 'lg' }),
    'border-white/60 bg-white/5 text-white backdrop-blur hover:border-white hover:bg-white/15 hover:text-white',
  );
  const label = tr(link.label, lang);
  return external ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {label}
    </a>
  ) : (
    <Link href={href} className={className}>
      {label}
    </Link>
  );
}

/** An image: the one chosen in the admin if any, otherwise the site default for this place. */
function Picture({
  id,
  fallback,
  ctx,
  className,
  priority,
}: {
  id?: string | null;
  fallback?: ImageKey;
  ctx: Ctx;
  className?: string;
  priority?: boolean;
}) {
  const meta = id ? ctx.media[id] : undefined;
  if (id) {
    return (
      <img
        src={`/api/media/${id}`}
        alt={meta ? tr(meta.alt, ctx.lang) : ''}
        width={meta?.width ?? undefined}
        height={meta?.height ?? undefined}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        className={cn('size-full object-cover', className)}
      />
    );
  }
  if (!fallback) return null;
  const image = IMAGES[fallback];
  return (
    <img
      src={image.src}
      alt={image.alt[ctx.lang]}
      width={image.width}
      height={image.height}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      className={cn('size-full object-cover', className)}
    />
  );
}

const Container = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('mx-auto max-w-6xl px-4 sm:px-6', className)}>{children}</div>
);

/** Kokonut UI "Background Paths": flowing white lines over the brand gradient. */
function FlowingLines() {
  return (
    <BackgroundPaths
      className="absolute inset-0 min-h-0 bg-transparent text-white/70"
      count={36}
      interactive
    >
      {null}
    </BackgroundPaths>
  );
}

// ---------------------------------------------------------------- home

/** CMS sections shown as slides of the home hero instead of bands further down. */
export const SLIDE_SECTION_KEYS = ['smart-center', 'schools'] as const;
const SLIDE_IMAGES: Record<string, ImageKey> = {
  'smart-center': 'heroSmartCenter',
  schools: 'heroPartners',
};

/** Home hero: INVEX-style photo slider (main message, the schools, then the slide sections). */
function HomeHero({ c, ctx }: { c: HeroContent; ctx: Ctx }) {
  const link = (l: CmsLink) => {
    const { href, external } = cmsHref(l.href, ctx.lang);
    return { href, external, label: tr(l.label, ctx.lang) };
  };
  const sl = ctx.slider;
  const slides: HeroSlide[] = [
    {
      label: tr(c.heading, ctx.lang),
      eyebrow: ctx.badge,
      title: tr(c.heading, ctx.lang),
      body: tr(c.body, ctx.lang) || undefined,
      primary: c.primary ? link(c.primary) : undefined,
      secondary: c.secondary ? link(c.secondary) : undefined,
      image: 'heroBuilders',
      mediaSrc: c.mediaId ? `/api/media/${c.mediaId}` : undefined,
    },
  ];
  if (sl) {
    slides.push({
      label: sl.programsLabel,
      eyebrow: sl.programsLabel,
      title: sl.programsTitle,
      body: sl.programsBody,
      primary: { href: `/${ctx.lang}/programs`, label: sl.programsCta },
      image: 'heroLab',
    });
  }
  for (const section of ctx.slideSections ?? []) {
    const cta = section.content as CtaContent;
    slides.push({
      label: tr(cta.heading, ctx.lang),
      title: tr(cta.heading, ctx.lang),
      body: tr(cta.body, ctx.lang) || undefined,
      primary: link(cta.link),
      image: SLIDE_IMAGES[section.key] ?? 'heroLab',
    });
  }
  return (
    <HeroSlider
      slides={slides}
      lang={ctx.lang}
      pauseLabel={sl?.pause ?? 'Pause'}
      playLabel={sl?.play ?? 'Play'}
    />
  );
}

const STAT_ICONS = [School, Layers, Baby];
const STAT_TONES = [
  'from-plum-600 to-violet-600',
  'from-aqua-500 to-blue-600',
  'from-sun-400 to-sun-700',
];

/** The brochure numbers (Magic UI Number Ticker): icon tiles in a glass card with a border beam. */
function Stats({ c, lang }: { c: CardsContent; lang: Locale }) {
  return (
    <section aria-label={tr(c.heading, lang)} className="relative z-10 mt-10 sm:mt-14">
      <BlurFade inView direction="up">
        <div className="relative overflow-hidden rounded-[2rem] bg-white/90 shadow-2xl shadow-plum-900/10 ring-1 ring-line backdrop-blur">
          <DotPattern className="text-plum-200/60 [mask-image:radial-gradient(400px_circle_at_center,white,transparent)]" />
          <dl className="relative grid grid-cols-1 gap-2 p-3 sm:grid-cols-3">
            {c.items.map((item, i) => {
              const value = tr(item.title, lang);
              const n = /^\d+$/.test(value) ? Number(value) : null;
              const Icon = STAT_ICONS[i % STAT_ICONS.length]!;
              return (
                <div
                  key={i}
                  className="group flex items-center gap-4 rounded-[1.5rem] px-4 py-4 transition-colors duration-300 hover:bg-lilac-50 sm:flex-col sm:gap-3 sm:py-6 sm:text-center"
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'flex size-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg shadow-plum-900/15 transition-transform duration-500 group-hover:-translate-y-1 group-hover:rotate-[-8deg]',
                      STAT_TONES[i % STAT_TONES.length],
                    )}
                  >
                    <Icon className="size-7" />
                  </span>
                  <div className="flex flex-col-reverse">
                    <dt className="text-sm text-ink-soft sm:text-base">{tr(item.body, lang)}</dt>
                    <dd
                      className="font-play bg-gradient-to-r from-plum-700 to-violet-600 bg-clip-text text-4xl font-extrabold text-transparent sm:text-5xl"
                      dir="ltr"
                    >
                      {n !== null ? (
                        <>
                          <span className="sr-only">{n}</span>
                          <NumberTicker aria-hidden="true" value={n} className="text-plum-600" />
                        </>
                      ) : (
                        value
                      )}
                    </dd>
                  </div>
                </div>
              );
            })}
          </dl>
          <BorderBeam duration={8} size={140} colorFrom="#7e2a86" colorTo="#1ea6dd" />
        </div>
      </BlurFade>
    </section>
  );
}

const ABOUT_ICONS = [Wrench, Rocket, Route, Sparkles];

/** "What makes us different": tall photo cards; the story slides up on hover (always shown on touch). */
function AboutBento({ c, ctx, first }: { c: CardsContent; ctx: Ctx; first: boolean }) {
  return (
    <section className="py-20">
      <BlurFade inView>
        <SectionTitle
          as={first ? 'h1' : 'h2'}
          title={
            <TextAnimate animation="blurInUp" by="word" as="span" once>
              {tr(c.heading, ctx.lang)}
            </TextAnimate>
          }
          lead={c.intro ? tr(c.intro, ctx.lang) : undefined}
        />
      </BlurFade>
      <ul className="mt-10 grid gap-5 md:grid-cols-3">
        {c.items.map((item, i) => {
          const Icon = ABOUT_ICONS[i % ABOUT_ICONS.length]!;
          const image = ABOUT_IMAGES[i % ABOUT_IMAGES.length]!;
          const body = tr(item.body, ctx.lang);
          return (
            <li key={i}>
              <BlurFade inView delay={0.1 * i} className="h-full">
                <article className="group relative isolate aspect-[4/5] overflow-hidden rounded-[2rem] bg-plum-900 shadow-xl shadow-plum-900/15 ring-1 ring-line md:aspect-[3/4]">
                  {item.mediaId ? (
                    <Picture
                      id={item.mediaId}
                      ctx={ctx}
                      className="absolute inset-0 -z-10 transition-transform duration-[1200ms] ease-out group-hover:scale-110"
                    />
                  ) : (
                    <img
                      src={image.src}
                      alt={image.alt[ctx.lang]}
                      width={image.width}
                      height={image.height}
                      loading="lazy"
                      decoding="async"
                      className="absolute inset-0 -z-10 size-full object-cover transition-transform duration-[1200ms] ease-out group-hover:scale-110"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute inset-0 -z-10 bg-gradient-to-t from-plum-900/95 via-plum-900/35 to-transparent transition-opacity duration-500"
                  />
                  {/* coloured glow that rises on hover */}
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-1/2 -z-10 h-full bg-gradient-to-t from-violet-600/70 to-transparent opacity-0 transition-all duration-700 group-hover:bottom-0 group-hover:opacity-100"
                  />
                  <span
                    aria-hidden="true"
                    className="font-play absolute top-5 end-5 text-5xl leading-none font-black text-white/25 transition-colors duration-500 group-hover:text-sun-400/80"
                    dir="ltr"
                  >
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div className="absolute inset-x-0 bottom-0 p-6 sm:p-7">
                    <span
                      aria-hidden="true"
                      className="flex size-14 items-center justify-center rounded-2xl bg-white/15 text-white ring-1 ring-white/30 backdrop-blur-md transition-all duration-500 group-hover:-translate-y-1 group-hover:rotate-[-8deg] group-hover:bg-sun-400 group-hover:text-plum-900"
                    >
                      <Icon className="size-7" />
                    </span>
                    <h3 className="font-play mt-4 text-2xl font-bold text-white">
                      {tr(item.title, ctx.lang)}
                    </h3>
                    {body ? (
                      <p className="mt-2 text-base leading-relaxed text-plum-50 transition-all duration-500 [@media(hover:hover)]:max-h-0 [@media(hover:hover)]:translate-y-3 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:max-h-40 [@media(hover:hover)]:group-focus-within:translate-y-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:max-h-40 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100">
                        {body}
                      </p>
                    ) : null}
                    <span
                      aria-hidden="true"
                      className="mt-4 block h-1 w-10 rounded-full bg-sun-400 transition-all duration-500 group-hover:w-20"
                    />
                  </div>
                </article>
              </BlurFade>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const STEP_ICONS = [PencilRuler, Wrench, FlaskConical, Presentation];
const MAGIC = { gradientColor: '#efe2f3', gradientFrom: '#7e2a86', gradientTo: '#1ea6dd' } as const;

/** A real sequence (idea → model, a partnership process): numbered Magic Cards beside a photo. */
function Steps({
  c,
  ctx,
  first,
  image,
}: {
  c: CardsContent;
  ctx: Ctx;
  first: boolean;
  image?: ImageKey;
}) {
  return (
    <section className="full-bleed bg-lilac-50 relative overflow-hidden py-24">
      <DotPattern className="text-plum-200/70 [mask-image:radial-gradient(600px_circle_at_top,white,transparent)]" />
      <Container className="relative grid items-center gap-12 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <BlurFade inView>
            <SectionTitle
              as={first ? 'h1' : 'h2'}
              title={tr(c.heading, ctx.lang)}
              lead={c.intro ? tr(c.intro, ctx.lang) : undefined}
            />
          </BlurFade>
          <ol className="mt-10 grid gap-4 sm:grid-cols-2">
            {c.items.map((item, i) => {
              const Icon = STEP_ICONS[i % STEP_ICONS.length]!;
              return (
                <li key={i}>
                  <BlurFade inView delay={0.08 * i} className="h-full">
                    <MagicCard className="h-full rounded-[1.75rem] p-6" {...MAGIC}>
                      <div className="flex items-center gap-3">
                        <span
                          className="font-play flex h-10 min-w-16 items-center justify-center rounded-full bg-plum-600 px-3 text-xl font-bold text-white"
                          dir="ltr"
                        >
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <Icon aria-hidden="true" className="size-6 text-aqua-500" />
                      </div>
                      <h3 className="font-play mt-4 text-xl font-bold">
                        {tr(item.title, ctx.lang)}
                      </h3>
                      {tr(item.body, ctx.lang) ? (
                        <p className="mt-1 text-ink-soft">{tr(item.body, ctx.lang)}</p>
                      ) : null}
                    </MagicCard>
                  </BlurFade>
                </li>
              );
            })}
          </ol>
        </div>
        {image || c.items.some((x) => x.mediaId) ? (
          <BlurFade inView delay={0.15} direction="up" className="mx-auto w-full max-w-md">
            <TriangleFrame className="aspect-square w-full">
              <Picture id={c.items.find((x) => x.mediaId)?.mediaId} fallback={image} ctx={ctx} />
            </TriangleFrame>
          </BlurFade>
        ) : null}
      </Container>
    </section>
  );
}

/** Home "from an idea to a first model": the path fills step by step beside a changing photo. */
async function Journey({ c, ctx, first }: { c: CardsContent; ctx: Ctx; first: boolean }) {
  const t = (await getDictionary(ctx.lang)).site.home;
  return (
    <section className="full-bleed bg-lilac-50 relative overflow-clip py-24">
      <DotPattern className="text-plum-200/70 [mask-image:radial-gradient(600px_circle_at_top,white,transparent)]" />
      <Container className="relative">
        <BlurFade inView>
          <SectionTitle
            as={first ? 'h1' : 'h2'}
            title={
              <TextAnimate animation="blurInUp" by="word" as="span" once>
                {tr(c.heading, ctx.lang)}
              </TextAnimate>
            }
            lead={c.intro ? tr(c.intro, ctx.lang) : undefined}
          />
        </BlurFade>
        <JourneySteps
          stepLabel={t.journeyStep}
          scrollHint={t.journeyScroll}
          steps={c.items.map((item, i) => {
            const Icon = STEP_ICONS[i % STEP_ICONS.length]!;
            const image = JOURNEY_IMAGES[i % JOURNEY_IMAGES.length]!;
            return {
              title: tr(item.title, ctx.lang),
              body: tr(item.body, ctx.lang),
              image: item.mediaId ? `/api/media/${item.mediaId}` : image.src,
              alt: item.mediaId ? '' : image.alt[ctx.lang],
              icon: <Icon aria-hidden="true" className="size-5" />,
            };
          })}
        />
      </Container>
    </section>
  );
}

const FIELD_ICONS: LucideIcon[] = [
  BrainCircuit,
  Bot,
  Code2,
  Wrench,
  FlaskConical,
  Gamepad2,
  Lightbulb,
  Orbit,
];
const FIELD_TONES = [
  'from-plum-600 to-violet-600',
  'from-aqua-500 to-blue-600',
  'from-violet-600 to-plum-500',
  'from-blue-500 to-aqua-400',
];

/** Learning fields as photo "focus cards"; each opens the programs filtered to that field. */
async function FieldTiles({ c, lang, first }: { c: CardsContent; lang: Locale; first: boolean }) {
  const t = (await getDictionary(lang)).site.home;
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;
  return (
    <section className="relative py-20">
      <DotPattern
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 text-plum-200/60 [mask-image:radial-gradient(60%_60%_at_50%_40%,white,transparent)]"
      />
      <div className="relative flex flex-wrap items-end justify-between gap-6">
        <BlurFade inView>
          <SectionTitle
            as={first ? 'h1' : 'h2'}
            title={
              <TextAnimate animation="blurInUp" by="word" as="span" once>
                {tr(c.heading, lang)}
              </TextAnimate>
            }
            lead={c.intro ? tr(c.intro, lang) : t.fieldsLead}
          />
        </BlurFade>
        <BlurFade inView delay={0.15}>
          <Link
            href={`/${lang}/programs`}
            className="group inline-flex items-center gap-2 rounded-full bg-plum-700 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-plum-900/20 transition-colors hover:bg-plum-900 focus-visible:ring-4 focus-visible:ring-aqua-400 focus-visible:outline-none"
          >
            {t.fieldsCta}
            <Arrow
              aria-hidden="true"
              className="size-4 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
            />
          </Link>
        </BlurFade>
      </div>
      <FieldCards
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        items={c.items.map((item, i) => {
          const Icon = FIELD_ICONS[i] ?? Sparkles;
          const field = INTERESTS[i];
          const image = FIELD_IMAGES[i % FIELD_IMAGES.length]!;
          return {
            title: tr(item.title, lang),
            href: field ? `/${lang}/programs?field=${field}` : null,
            image: image.src,
            alt: image.alt[lang],
            icon: <Icon className="size-5 sm:size-6" />,
            tone: FIELD_TONES[i % FIELD_TONES.length]!,
          };
        })}
      />
    </section>
  );
}

const STAGE_ICONS = [Network, Bot, HardHat, Lightbulb];
const STAGE_TONES = [
  'bg-sun-400 text-plum-900',
  'bg-aqua-500 text-white',
  'bg-blue-600 text-white',
  'bg-plum-600 text-white',
];

/** Age groups as an expanding photo accordion: one idea that grows with the child. */
async function AgePath({ c, lang, first }: { c: CardsContent; lang: Locale; first: boolean }) {
  const t = (await getDictionary(lang)).site.home;
  return (
    <section className="py-20">
      <BlurFade inView>
        <SectionTitle
          as={first ? 'h1' : 'h2'}
          title={
            <TextAnimate animation="blurInUp" by="word" as="span" once>
              {tr(c.heading, lang)}
            </TextAnimate>
          }
          lead={c.intro ? tr(c.intro, lang) : t.ageLead}
        />
      </BlurFade>
      <AgeAccordion
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        cta={t.ageCta}
        stages={c.items.map((item, i) => {
          const Icon = STAGE_ICONS[i % STAGE_ICONS.length]!;
          const image = AGE_IMAGES[i % AGE_IMAGES.length]!;
          const age = AGE_GROUPS[i];
          return {
            title: tr(item.title, lang),
            body: tr(item.body, lang),
            image: image.src,
            alt: image.alt[lang],
            href: age ? `/${lang}/programs?age=${age}` : `/${lang}/programs`,
            icon: <Icon aria-hidden="true" className="size-4" />,
            tone: STAGE_TONES[i % STAGE_TONES.length]!,
            badge: t.stage.replace('{n}', String(i + 1)),
          };
        })}
      />
    </section>
  );
}

// ---------------------------------------------------------------- every page

/** The first section of an inner page: gradient banner with flowing lines and the page's photo. */
function PageBanner({
  heading,
  body,
  primary,
  secondary,
  mediaId,
  ctx,
}: {
  heading: string;
  body?: string;
  primary?: CmsLink;
  secondary?: CmsLink;
  mediaId?: string | null;
  ctx: Ctx;
}) {
  const image = PAGE_IMAGES[ctx.pageKey];
  const hasImage = Boolean(mediaId || image);
  return (
    <section className="full-bleed bg-brand relative isolate overflow-hidden text-white">
      <FlowingLines />
      <Container
        className={cn(
          'relative grid items-center gap-10 pt-12 pb-4 md:pt-16',
          hasImage && 'md:grid-cols-[1.3fr_1fr]',
        )}
      >
        <div>
          <TextAnimate
            as="h1"
            by="word"
            animation="blurInUp"
            once
            className="font-play text-4xl leading-[1.15] font-extrabold text-balance sm:text-5xl lg:text-6xl"
          >
            {heading}
          </TextAnimate>
          {body ? (
            <BlurFade delay={0.25}>
              <RichText
                text={body}
                className="mt-5 max-w-[60ch] text-lg leading-relaxed text-plum-100"
              />
            </BlurFade>
          ) : null}
          {primary || secondary ? (
            <BlurFade delay={0.4}>
              <div className="mt-8 flex flex-wrap gap-3">
                {primary ? <CtaLink link={primary} lang={ctx.lang} onDark /> : null}
                {secondary ? <GhostLink link={secondary} lang={ctx.lang} /> : null}
              </div>
            </BlurFade>
          ) : null}
        </div>
        {hasImage ? (
          <BlurFade delay={0.25} direction="up" className="mx-auto w-full max-w-sm">
            <TriangleFrame className="aspect-square w-full">
              <Picture id={mediaId} fallback={image} ctx={ctx} priority />
            </TriangleFrame>
          </BlurFade>
        ) : null}
      </Container>
      <Wave className="relative text-paper" />
    </section>
  );
}

const STATEMENT_ICONS: Record<string, LucideIcon> = { vision: Eye, mission: Target };

/** Text sections after the first one: Magic Cards, side by side when they follow each other. */
function Statements({ items, ctx }: { items: { s: CmsSection; c: TextContent }[]; ctx: Ctx }) {
  return (
    <div className={cn('grid gap-5 py-10', items.length > 1 && 'md:grid-cols-2')}>
      {items.map(({ s, c }, i) => {
        const Icon = STATEMENT_ICONS[s.key] ?? BookOpen;
        return (
          <BlurFade key={s.id} inView delay={0.1 * i} className="h-full">
            <MagicCard className="h-full rounded-[2rem] p-8" {...MAGIC}>
              <span
                aria-hidden="true"
                className="flex size-14 items-center justify-center rounded-2xl bg-plum-600 text-white"
              >
                <Icon className="size-7" />
              </span>
              {tr(c.heading, ctx.lang) ? (
                <h2 className="font-play mt-5 text-3xl font-bold text-plum-700">
                  {tr(c.heading, ctx.lang)}
                </h2>
              ) : null}
              <RichText
                text={tr(c.body, ctx.lang)}
                className="mt-3 text-lg leading-relaxed text-ink-soft"
              />
            </MagicCard>
          </BlurFade>
        );
      })}
    </div>
  );
}

const CARD_ICONS: LucideIcon[] = [Sparkles, Rocket, Target, Lightbulb, Wrench, BookOpen];

/** Any other cards section: Magic Cards with an icon (or the card's own photo). */
function FeatureCards({ c, ctx, first }: { c: CardsContent; ctx: Ctx; first: boolean }) {
  if (!c.items.length) return null;
  return (
    <section className="py-16">
      {tr(c.heading, ctx.lang) ? (
        <BlurFade inView>
          <SectionTitle
            as={first ? 'h1' : 'h2'}
            title={tr(c.heading, ctx.lang)}
            lead={c.intro ? tr(c.intro, ctx.lang) : undefined}
          />
        </BlurFade>
      ) : null}
      <ul className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {c.items.map((item, i) => {
          const Icon = CARD_ICONS[i % CARD_ICONS.length]!;
          return (
            <li key={i}>
              <BlurFade inView delay={0.06 * i} className="h-full">
                <MagicCard className="group h-full overflow-hidden rounded-[1.75rem]" {...MAGIC}>
                  {item.mediaId ? (
                    <div className="aspect-video overflow-hidden">
                      <Picture
                        id={item.mediaId}
                        ctx={ctx}
                        className="transition-transform duration-500 group-hover:scale-105"
                      />
                    </div>
                  ) : null}
                  <div className="p-6">
                    {item.mediaId ? null : (
                      <span
                        aria-hidden="true"
                        className="mb-4 flex size-12 items-center justify-center rounded-2xl bg-lilac-100 text-plum-600"
                      >
                        <Icon className="size-6" />
                      </span>
                    )}
                    <h3 className="font-play text-xl font-bold">{tr(item.title, ctx.lang)}</h3>
                    {tr(item.body, ctx.lang) ? (
                      <p className="mt-2 text-ink-soft">{tr(item.body, ctx.lang)}</p>
                    ) : null}
                  </div>
                </MagicCard>
              </BlurFade>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Bands whose photo sits on the other side, so stacked bands do not repeat one layout. */
/** Home "English for everyday life": photo with floating fact badges beside the message. */
async function EnglishBand({ c, ctx, first }: { c: CtaContent; ctx: Ctx; first: boolean }) {
  const t = (await getDictionary(ctx.lang)).site.home.english;
  const Heading = first ? 'h1' : 'h2';
  const facts = [
    {
      icon: <Users aria-hidden="true" className="size-5" />,
      label: t.group,
      tone: 'bg-sun-400 text-plum-900',
    },
    {
      icon: <Globe2 aria-hidden="true" className="size-5" />,
      label: t.teacher,
      tone: 'bg-aqua-500 text-white',
    },
    {
      icon: <Laptop aria-hidden="true" className="size-5" />,
      label: t.pearson,
      tone: 'bg-white text-plum-700',
    },
  ];
  const image = ENGLISH_IMAGE;
  return (
    <section className="py-16">
      <BlurFade inView direction="up">
        <div className="bg-brand relative isolate grid overflow-hidden rounded-[2.25rem] text-white md:grid-cols-[1.05fr_1fr]">
          <ShineBorder borderWidth={2} shineColor={['#3dbbeb', '#ffc845', '#efe2f3']} />
          <DotPattern className="text-white/15 [mask-image:radial-gradient(420px_circle_at_top_left,white,transparent)]" />
          <div className="relative p-8 sm:p-12">
            <span className="font-play inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-sm font-bold ring-1 ring-white/25 backdrop-blur">
              <span aria-hidden="true" className="text-base" dir="ltr">
                ABC
              </span>
              {t.ages}
            </span>
            <Heading className="font-play mt-4 text-3xl font-extrabold text-balance sm:text-4xl">
              {tr(c.heading, ctx.lang)}
            </Heading>
            {tr(c.body, ctx.lang) ? (
              <p className="mt-4 max-w-[55ch] text-lg leading-relaxed text-plum-100">
                {tr(c.body, ctx.lang)}
              </p>
            ) : null}
            <ul className="mt-6 flex flex-wrap gap-2.5">
              {facts.map((f) => (
                <li
                  key={f.label}
                  className="inline-flex items-center gap-2 rounded-full bg-white/10 py-1.5 ps-1.5 pe-4 text-sm font-semibold ring-1 ring-white/20"
                >
                  <span
                    className={cn('flex size-8 items-center justify-center rounded-full', f.tone)}
                  >
                    {f.icon}
                  </span>
                  {f.label}
                </li>
              ))}
            </ul>
            {c.link ? (
              <div className="mt-8">
                <CtaLink link={c.link} lang={ctx.lang} onDark />
              </div>
            ) : null}
          </div>
          <div className="relative min-h-80 overflow-hidden md:order-first">
            <img
              src={image.src}
              alt={image.alt[ctx.lang]}
              width={image.width}
              height={image.height}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 size-full object-cover transition-transform duration-[1200ms] hover:scale-105"
            />
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-transparent to-violet-600/60 rtl:bg-gradient-to-l"
            />
            {/* floating speech bubbles */}
            <span
              aria-hidden="true"
              className="animate-float font-play absolute top-6 start-6 rounded-2xl rounded-ss-sm bg-white px-4 py-2 text-lg font-bold text-plum-700 shadow-xl"
              dir="ltr"
            >
              Hello! 👋
            </span>
            <span
              aria-hidden="true"
              className="animate-float font-play absolute end-6 bottom-8 rounded-2xl rounded-ee-sm bg-sun-400 px-4 py-2 text-lg font-bold text-plum-900 shadow-xl [animation-delay:-3s]"
              dir="ltr"
            >
              Let&apos;s talk!
            </span>
          </div>
        </div>
      </BlurFade>
    </section>
  );
}

const CTA_FLIPPED = new Set(['smart-center']);

const CTA_IMAGES: Record<string, ImageKey> = {
  english: 'english',
  'smart-center': 'smartCenter',
  schools: 'schools',
};

/** Call to action: a gradient band with a shining border, dots, and a photo beside it. */
function CtaBand({
  c,
  s,
  ctx,
  first,
}: {
  c: Omit<CtaContent, 'link'> & { link?: CmsLink };
  s: CmsSection;
  ctx: Ctx;
  first: boolean;
}) {
  const image = CTA_IMAGES[s.key];
  const flipped = CTA_FLIPPED.has(s.key);
  const Heading = first ? 'h1' : 'h2';
  return (
    <section className="py-8">
      <BlurFade inView direction="up">
        <div
          className={cn(
            'bg-brand relative isolate grid overflow-hidden rounded-[2.25rem] text-white',
            image && (flipped ? 'md:grid-cols-[1fr_1.1fr]' : 'md:grid-cols-[1.1fr_1fr]'),
          )}
        >
          <ShineBorder borderWidth={2} shineColor={['#3dbbeb', '#ffc845', '#efe2f3']} />
          <DotPattern className="text-white/15 [mask-image:radial-gradient(420px_circle_at_top_left,white,transparent)]" />
          <div className="relative p-8 sm:p-12">
            <Heading className="font-play text-3xl font-extrabold sm:text-4xl">
              {tr(c.heading, ctx.lang)}
            </Heading>
            {tr(c.body, ctx.lang) ? (
              <p className="mt-4 max-w-[55ch] text-lg leading-relaxed text-plum-100">
                {tr(c.body, ctx.lang)}
              </p>
            ) : null}
            {c.link ? (
              <div className="mt-8">
                <CtaLink link={c.link} lang={ctx.lang} onDark />
              </div>
            ) : null}
          </div>
          {image ? (
            <div className={cn('relative min-h-64 overflow-hidden', flipped && 'md:order-first')}>
              <Picture
                fallback={image}
                ctx={ctx}
                className="absolute inset-0 transition-transform duration-700 hover:scale-105"
              />
              <div
                aria-hidden="true"
                className={cn(
                  'absolute inset-0 from-transparent to-violet-600/70',
                  flipped
                    ? 'bg-gradient-to-r rtl:bg-gradient-to-l'
                    : 'bg-gradient-to-l rtl:bg-gradient-to-r',
                )}
              />
            </div>
          ) : null}
        </div>
      </BlurFade>
    </section>
  );
}

/** Home sections with their own layout; any other home section uses the generic one. */
const HOME_CARDS = new Set(['stats', 'about', 'journey', 'fields', 'age-groups']);

function HomeSection({ s, ctx, first }: { s: CmsSection; ctx: Ctx; first: boolean }) {
  if (s.type === 'HERO') return <HomeHero c={s.content as HeroContent} ctx={ctx} />;
  const c = s.content as CardsContent;
  if (!c.items.length) return null;
  switch (s.key) {
    case 'stats':
      return <Stats c={c} lang={ctx.lang} />;
    case 'about':
      return <AboutBento c={c} ctx={ctx} first={first} />;
    case 'journey':
      return <Journey c={c} ctx={ctx} first={first} />;
    case 'fields':
      return <FieldTiles c={c} lang={ctx.lang} first={first} />;
    default:
      return <AgePath c={c} lang={ctx.lang} first={first} />;
  }
}

function Section({ s, ctx, first }: { s: CmsSection; ctx: Ctx; first: boolean }) {
  if (
    ctx.pageKey === 'home' &&
    (s.type === 'HERO' || (s.type === 'CARDS' && HOME_CARDS.has(s.key)))
  ) {
    return <HomeSection s={s} ctx={ctx} first={first} />;
  }
  switch (s.type) {
    case 'HERO': {
      const c = s.content as HeroContent;
      return first ? (
        <PageBanner
          heading={tr(c.heading, ctx.lang)}
          body={tr(c.body, ctx.lang)}
          primary={c.primary}
          secondary={c.secondary}
          mediaId={c.mediaId}
          ctx={ctx}
        />
      ) : (
        <CtaBand
          c={{ heading: c.heading, body: c.body, link: c.primary ?? c.secondary }}
          s={s}
          ctx={ctx}
          first={false}
        />
      );
    }
    case 'TEXT': {
      const c = s.content as TextContent;
      return first ? (
        <PageBanner heading={tr(c.heading, ctx.lang)} body={tr(c.body, ctx.lang)} ctx={ctx} />
      ) : (
        <Statements items={[{ s, c }]} ctx={ctx} />
      );
    }
    case 'CARDS': {
      const c = s.content as CardsContent;
      if (s.key === 'process') return <Steps c={c} ctx={ctx} first={first} />;
      if (s.key === 'fields') return <FieldTiles c={c} lang={ctx.lang} first={first} />;
      return first ? (
        <>
          <PageBanner
            heading={tr(c.heading, ctx.lang)}
            body={c.intro ? tr(c.intro, ctx.lang) : undefined}
            ctx={ctx}
          />
          <FeatureCards
            c={{ ...c, heading: { ar: '', en: '' }, intro: undefined }}
            ctx={ctx}
            first={false}
          />
        </>
      ) : (
        <FeatureCards c={c} ctx={ctx} first={false} />
      );
    }
    case 'CTA':
      if (ctx.pageKey === 'home' && s.key === 'english')
        return <EnglishBand c={s.content as CtaContent} ctx={ctx} first={first} />;
      return <CtaBand c={s.content as CtaContent} s={s} ctx={ctx} first={first} />;
  }
}

/**
 * Renders a page's sections in order. The first section, whatever its type, carries the page's h1
 * (inner pages show it as a banner). Consecutive text sections sit side by side.
 * `after` inserts live content (e.g. featured programs) right after the section with that key.
 * `badge` is the small shining line above the home title.
 */
export function CmsSections({
  page,
  lang,
  after = {},
  badge,
  slider,
}: {
  page: CmsPage;
  lang: Locale;
  after?: Record<string, ReactNode>;
  badge?: string;
  /** home only: the slider copy; the slide sections then move into the hero */
  slider?: SliderTexts;
}) {
  const isSlide = (s: CmsSection) =>
    Boolean(slider) &&
    page.key === 'home' &&
    s.type === 'CTA' &&
    (SLIDE_SECTION_KEYS as readonly string[]).includes(s.key);
  const ctx: Ctx = {
    lang,
    media: page.media ?? {},
    pageKey: page.key,
    badge,
    slider,
    slideSections: page.sections.filter(isSlide),
  };
  const out: ReactNode[] = [];
  const sections = page.sections.filter((s) => !isSlide(s));
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i]!;
    const first = i === 0;
    if (s.type === 'TEXT' && !first) {
      // group this and the following text sections into one row of statements
      const group = [{ s, c: s.content as TextContent }];
      while (sections[i + 1]?.type === 'TEXT' && !after[sections[i]!.key]) {
        i++;
        group.push({ s: sections[i]!, c: sections[i]!.content as TextContent });
      }
      out.push(<Statements key={s.id} items={group} ctx={ctx} />);
      const extra = after[sections[i]!.key];
      if (extra) out.push(<Fragment key={`${s.id}-after`}>{extra}</Fragment>);
      continue;
    }
    out.push(<Section key={s.id} s={s} ctx={ctx} first={first} />);
    const extra = after[s.key];
    if (extra) out.push(<Fragment key={`${s.id}-after`}>{extra}</Fragment>);
  }
  return <>{out}</>;
}
