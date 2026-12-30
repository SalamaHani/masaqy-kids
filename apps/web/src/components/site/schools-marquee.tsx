import Link from 'next/link';
import type { ProgramCard } from '@masaqy/contracts';
import { Marquee } from '@/components/magic/marquee';
import { BlurFade } from '@/components/magic/blur-fade';
import { tr } from '@/lib/cms';
import type { Locale } from '@/lib/i18n';
import { programCover } from '@/lib/imagery';

function Chip({ p, lang }: { p: ProgramCard; lang: Locale }) {
  const cover = p.imageId ? `/api/media/${p.imageId}` : programCover(p.slug);
  return (
    <Link
      href={`/${lang}/programs/${p.slug}`}
      tabIndex={-1}
      className="group flex w-80 items-center gap-3 rounded-full bg-white p-2 pe-6 ring-1 ring-line transition-shadow hover:shadow-lg hover:shadow-plum-900/10 hover:ring-plum-200"
    >
      {cover ? (
        <img
          src={cover}
          alt=""
          loading="lazy"
          className="size-16 shrink-0 rounded-full object-cover"
        />
      ) : (
        <span className="size-16 shrink-0 rounded-full bg-lilac-100" />
      )}
      <span className="font-play line-clamp-2 leading-tight font-bold text-ink group-hover:text-plum-700">
        {tr(p.name, lang)}
      </span>
    </Link>
  );
}

/**
 * All specialized schools in two drifting rows (Magic UI Marquee, via 21st.dev).
 * The moving rows repeat their items, so they are decorative for assistive technology;
 * a plain list carries the same links once for screen readers and keyboard users.
 */
export function SchoolsMarquee({
  programs,
  lang,
  title,
  lead,
}: {
  programs: ProgramCard[];
  lang: Locale;
  title: string;
  lead: string;
}) {
  if (programs.length < 4) return null;
  const half = Math.ceil(programs.length / 2);
  return (
    <section
      aria-labelledby="schools-marquee"
      className="full-bleed bg-lilac-50 overflow-hidden py-20"
    >
      <BlurFade inView className="mx-auto max-w-6xl px-4 sm:px-6">
        <h2 id="schools-marquee" className="font-play text-3xl font-bold text-plum-700 sm:text-5xl">
          {title}
        </h2>
        <p className="mt-4 max-w-[60ch] text-lg text-ink-soft">{lead}</p>
      </BlurFade>
      <ul className="sr-only">
        {programs.map((p) => (
          <li key={p.id}>
            <Link href={`/${lang}/programs/${p.slug}`}>{tr(p.name, lang)}</Link>
          </li>
        ))}
      </ul>
      <div
        aria-hidden="true"
        className="relative mt-12 [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]"
      >
        <Marquee pauseOnHover className="[--duration:60s] [--gap:1rem]">
          {programs.slice(0, half).map((p) => (
            <Chip key={p.id} p={p} lang={lang} />
          ))}
        </Marquee>
        <Marquee pauseOnHover reverse className="[--duration:70s] [--gap:1rem]">
          {programs.slice(half).map((p) => (
            <Chip key={p.id} p={p} lang={lang} />
          ))}
        </Marquee>
      </div>
    </section>
  );
}
