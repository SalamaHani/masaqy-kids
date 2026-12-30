import Image from 'next/image';
import Link from 'next/link';
import type { ReactElement, ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Ghost,
  Instagram,
  Linkedin,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Youtube,
} from 'lucide-react';
import type { SiteSettings } from '@masaqy/contracts';
import { getCmsPage, getSettings, tr } from '@/lib/cms';
import { BlurFade } from '@/components/magic/blur-fade';
import { DotPattern } from '@/components/magic/dot-pattern';
import { CapsuleStreaks, Wave } from '@/components/site/decor';
import { IMAGES } from '@/lib/imagery';
import type { Dictionary, Locale } from '@/lib/i18n';

type SocialKey = keyof SiteSettings['socials'];

const XIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M18.9 1.15h3.68l-8.04 9.19L24 22.85h-7.4l-5.8-7.59-6.64 7.59H.47l8.6-9.83L0 1.15h7.6l5.24 6.93zm-1.3 19.5h2.04L6.49 3.24H4.3z" />
  </svg>
);

const TikTokIcon = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12.53.02C13.84 0 15.14.01 16.44 0c.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03a10.4 10.4 0 0 1-5.82-1.9c-.01 2.92.01 5.84-.02 8.75a7.6 7.6 0 0 1-1.35 3.94 7.47 7.47 0 0 1-5.91 3.21 7.3 7.3 0 0 1-4.08-1.03 7.55 7.55 0 0 1-3.65-5.71c-.02-.5-.03-1-.01-1.49a7.5 7.5 0 0 1 8.73-6.68c.02 1.48-.04 2.96-.04 4.44a3.42 3.42 0 0 0-4.38 2.12c-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87a3.3 3.3 0 0 0 2.77-1.61c.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
  </svg>
);

const SOCIAL_ICONS: Record<SocialKey, (p: { className?: string }) => ReactNode> = {
  instagram: Instagram,
  x: XIcon,
  tiktok: TikTokIcon,
  snapchat: Ghost,
  youtube: Youtube,
  linkedin: Linkedin,
};

/**
 * Footer (requirements §4.1), laid out after the "big footer with CTA" templates on 21st.dev:
 * an enrolment call to action that overlaps the band, page links in two groups, contact details
 * and socials from the admin settings, legal links (only when published) and a large wordmark.
 * Empty settings are simply not shown.
 */
export async function SiteFooter({ lang, t }: { lang: Locale; t: Dictionary }) {
  const [settings, privacy, terms] = await Promise.all([
    getSettings(),
    getCmsPage('privacy'),
    getCmsPage('terms'),
  ]);
  const f = t.site.footer;
  const n = t.site.nav;
  const Arrow = lang === 'ar' ? ArrowLeft : ArrowRight;

  const groups = [
    {
      title: f.explore,
      links: [
        { href: `/${lang}/about`, label: n.about },
        { href: `/${lang}/programs`, label: n.programs },
        { href: `/${lang}/courses`, label: n.courses },
        { href: `/${lang}/smart-center`, label: n.smartCenter },
        { href: `/${lang}/schools`, label: n.schools },
      ],
    },
    {
      title: f.platform,
      links: [
        { href: `/${lang}/projects`, label: n.gallery },
        { href: `/${lang}/verify`, label: n.verify },
        { href: `/${lang}/faq`, label: n.faq },
        { href: `/${lang}/contact`, label: n.contact },
        { href: `/${lang}/login`, label: n.login },
      ],
    },
  ];
  const legal = [
    privacy ? { href: `/${lang}/privacy`, label: f.privacy } : null,
    terms ? { href: `/${lang}/terms`, label: f.terms } : null,
  ].filter((x): x is { href: string; label: string } => x !== null);

  const s: SiteSettings | null = settings;
  type Contact = { href: string; label: string; ltr: boolean; icon: ReactElement };
  const iconCls = 'size-4 shrink-0 text-sun-300';
  const contact: Contact[] = s
    ? [
        s.phone
          ? {
              href: `tel:${s.phone}`,
              label: s.phone,
              ltr: true,
              icon: <Phone aria-hidden="true" className={iconCls} />,
            }
          : null,
        s.whatsapp
          ? {
              href: `https://wa.me/${s.whatsapp.replace('+', '')}`,
              label: `WhatsApp ${s.whatsapp}`,
              ltr: true,
              icon: <MessageCircle aria-hidden="true" className={iconCls} />,
            }
          : null,
        s.email
          ? {
              href: `mailto:${s.email}`,
              label: s.email,
              ltr: true,
              icon: <Mail aria-hidden="true" className={iconCls} />,
            }
          : null,
        tr(s.address, lang)
          ? {
              href: '',
              label: tr(s.address, lang),
              ltr: false,
              icon: <MapPin aria-hidden="true" className={iconCls} />,
            }
          : null,
      ].filter((x): x is Contact => x !== null)
    : [];
  const socials = s
    ? (Object.entries(s.socials) as [SocialKey, string][]).filter(([, url]) => url)
    : [];
  const kids = IMAGES.heroKids;

  return (
    <footer className="relative mt-28 text-plum-100">
      {/* call to action, overlapping the band below */}
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
        <BlurFade inView>
          <div className="relative isolate overflow-hidden rounded-[2rem] bg-gradient-to-br from-plum-700 via-violet-600 to-aqua-500 px-6 py-10 shadow-2xl shadow-plum-900/30 sm:px-12 sm:py-14">
            <DotPattern className="-z-10 text-white/20 [mask-image:radial-gradient(500px_circle_at_top,white,transparent)]" />
            <span
              aria-hidden="true"
              className="animate-float absolute -top-16 -end-10 -z-10 size-64 rounded-full bg-sun-400/30 blur-3xl"
            />
            <div className="grid items-center gap-8 lg:grid-cols-[1.4fr_1fr]">
              <div>
                <p className="font-play inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold tracking-wide text-white ring-1 ring-white/25 backdrop-blur">
                  <span className="size-2 animate-pulse rounded-full bg-sun-400" />
                  {f.tagline}
                </p>
                <h2 className="font-play mt-4 text-3xl leading-tight font-bold text-balance text-white sm:text-4xl">
                  {f.ctaTitle}
                </h2>
                <p className="mt-3 max-w-[52ch] text-base leading-relaxed text-plum-50 sm:text-lg">
                  {f.ctaBody}
                </p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <Link
                    href={`/${lang}/register`}
                    className="group inline-flex items-center gap-2 rounded-full bg-sun-400 px-6 py-3 font-bold text-plum-900 shadow-lg shadow-plum-900/30 transition-transform hover:-translate-y-0.5 hover:bg-sun-300 focus-visible:ring-4 focus-visible:ring-white focus-visible:outline-none"
                  >
                    {f.ctaPrimary}
                    <Arrow
                      aria-hidden="true"
                      className="size-4 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                    />
                  </Link>
                  <Link
                    href={`/${lang}/contact`}
                    className="inline-flex items-center gap-2 rounded-full bg-white/10 px-6 py-3 font-bold text-white ring-1 ring-white/40 backdrop-blur transition-colors hover:bg-white/20 focus-visible:ring-4 focus-visible:ring-white focus-visible:outline-none"
                  >
                    <MessageCircle aria-hidden="true" className="size-4" />
                    {f.ctaSecondary}
                  </Link>
                </div>
              </div>
              <div aria-hidden="true" className="relative hidden justify-center lg:flex">
                <span className="absolute inset-6 rotate-6 rounded-[1.75rem] bg-white/15 ring-1 ring-white/25" />
                <Image
                  src={kids.src}
                  alt=""
                  width={kids.width}
                  height={kids.height}
                  className="relative h-72 w-auto -rotate-3 rounded-[1.75rem] object-cover shadow-2xl ring-4 ring-white/40 transition-transform duration-500 hover:rotate-0"
                />
              </div>
            </div>
          </div>
        </BlurFade>
      </div>

      {/* the band */}
      <div className="-mt-24">
        <Wave className="-mb-px text-violet-600" />
        <div className="relative isolate overflow-hidden bg-gradient-to-b from-violet-600 via-violet-800 to-plum-900 pt-32">
          <CapsuleStreaks subtle />
          <div className="relative mx-auto grid max-w-6xl gap-10 px-4 pb-12 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1.3fr]">
            <BlurFade inView>
              <span className="inline-block rounded-2xl bg-white px-4 py-2.5 shadow-lg shadow-plum-900/30">
                <Image
                  src="/brand/logo.png"
                  alt={t.common.logoAlt}
                  width={792}
                  height={232}
                  className="h-9 w-auto"
                />
              </span>
              <p className="mt-4 max-w-[42ch] text-sm leading-relaxed">{f.about}</p>
              {socials.length ? (
                <div className="mt-6">
                  <h2 className="sr-only">{f.follow}</h2>
                  <ul className="flex flex-wrap gap-2.5">
                    {socials.map(([key, url]) => {
                      const Icon = SOCIAL_ICONS[key];
                      return (
                        <li key={key}>
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={f.socials[key]}
                            title={f.socials[key]}
                            className="flex size-10 items-center justify-center rounded-full bg-white/10 text-white ring-1 ring-white/20 transition-all duration-300 hover:-translate-y-1 hover:bg-sun-400 hover:text-plum-900 hover:ring-sun-400 focus-visible:ring-4 focus-visible:ring-aqua-400 focus-visible:outline-none"
                          >
                            <Icon className="size-[18px]" />
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : null}
            </BlurFade>

            {groups.map((g, gi) => (
              <BlurFade key={g.title} inView delay={0.08 * (gi + 1)}>
                <nav aria-label={g.title}>
                  <h2 className="font-play mb-4 text-base font-bold text-white">{g.title}</h2>
                  <ul className="space-y-2.5 text-sm">
                    {g.links.map((l) => (
                      <li key={l.href}>
                        <Link
                          href={l.href}
                          className="group inline-flex items-center gap-2 transition-colors hover:text-white"
                        >
                          <span
                            aria-hidden="true"
                            className="h-0.5 w-0 rounded-full bg-sun-400 transition-all duration-300 group-hover:w-3"
                          />
                          {l.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              </BlurFade>
            ))}

            <BlurFade inView delay={0.24}>
              <h2 className="font-play mb-4 text-base font-bold text-white">{f.contact}</h2>
              {contact.length ? (
                <ul className="space-y-3 text-sm">
                  {contact.map((c) => (
                    <li key={c.label} className="flex items-start gap-3">
                      <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-white/10 ring-1 ring-white/15">
                        {c.icon}
                      </span>
                      {c.href ? (
                        <a
                          href={c.href}
                          dir={c.ltr ? 'ltr' : undefined}
                          className="pt-1 transition-colors hover:text-white"
                        >
                          {c.label}
                        </a>
                      ) : (
                        <span className="pt-1">{c.label}</span>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Link
                  href={`/${lang}/contact`}
                  className="group flex items-center gap-3 rounded-2xl bg-white/10 p-4 text-sm ring-1 ring-white/15 transition-colors hover:bg-white/15"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-sun-400 text-plum-900">
                    <MessageCircle aria-hidden="true" className="size-5" />
                  </span>
                  <span className="font-semibold text-white">{f.ctaSecondary}</span>
                  <Arrow
                    aria-hidden="true"
                    className="ms-auto size-4 transition-transform group-hover:translate-x-1 rtl:group-hover:-translate-x-1"
                  />
                </Link>
              )}
            </BlurFade>
          </div>

          {/* wordmark */}
          <p
            aria-hidden="true"
            className="font-play pointer-events-none relative -mb-4 bg-gradient-to-b from-white/20 to-transparent bg-clip-text text-center text-[17vw] leading-none font-black tracking-tight text-transparent select-none lg:text-[12rem]"
            dir="ltr"
          >
            MASAQY KIDS
          </p>

          <div className="relative border-t border-white/15">
            <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs sm:px-6">
              <p>{f.rights.replace('{year}', String(new Date().getFullYear()))}</p>
              <div className="flex flex-wrap items-center gap-5">
                {legal.length ? (
                  <nav aria-label={f.legal}>
                    <ul className="flex gap-4">
                      {legal.map((l) => (
                        <li key={l.href}>
                          <Link href={l.href} className="hover:text-white hover:underline">
                            {l.label}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </nav>
                ) : null}
                <a
                  href="#main"
                  className="group inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 font-semibold text-white ring-1 ring-white/20 transition-colors hover:bg-white/20"
                >
                  <ArrowUp
                    aria-hidden="true"
                    className="size-3.5 transition-transform group-hover:-translate-y-0.5"
                  />
                  {f.backToTop}
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
