import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  ArrowLeft,
  Bot,
  BrainCircuit,
  Code2,
  FlaskConical,
  Gamepad2,
  Lightbulb,
  Orbit,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import {
  AGE_GROUPS,
  AVAILABILITIES,
  type Availability,
  DELIVERY_MODES,
  INTERESTS,
  LEVELS,
  formatSar,
  type CourseCard as CourseCardData,
  type ProgramCard as ProgramCardData,
  type ProgramField,
} from '@masaqy/contracts';
import { Badge, Button, cn, Input, Select } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import type { CatalogFilters } from '@/lib/catalog';
import { formatDate } from '@/lib/datetime';
import { programCover } from '@/lib/imagery';
import type { Dictionary, Locale } from '@/lib/i18n';

type T = Dictionary['catalog'];

const FIELD_STYLE: Record<ProgramField, { icon: LucideIcon; tile: string }> = {
  AI: { icon: BrainCircuit, tile: 'bg-plum-100 text-plum-700' },
  ROBOTICS: { icon: Bot, tile: 'bg-blue-100 text-blue-700' },
  CODING: { icon: Code2, tile: 'bg-sky-200 text-blue-700' },
  ENGINEERING: { icon: Wrench, tile: 'bg-sun-300 text-sun-700' },
  SCIENCE: { icon: FlaskConical, tile: 'bg-success-bg text-success' },
  GAMES: { icon: Gamepad2, tile: 'bg-plum-50 text-plum-600' },
  ENTREPRENEURSHIP: { icon: Lightbulb, tile: 'bg-warning-bg text-warning' },
  FUTURE_TECH: { icon: Orbit, tile: 'bg-blue-50 text-blue-600' },
};

/**
 * The picture of a program or course: the image chosen in the admin, else the program's
 * cover photo, else a tinted tile with the field's icon.
 */
export function CatalogVisual({
  field,
  imageId,
  cover,
  alt,
  className,
}: {
  field: ProgramField;
  imageId: string | null;
  cover?: string | null;
  alt: string;
  className?: string;
}) {
  const src = imageId ? `/api/media/${imageId}` : cover;
  if (src) {
    return (
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={cn('w-full object-cover', className)}
      />
    );
  }
  const { icon: Icon, tile } = FIELD_STYLE[field];
  return (
    <div
      className={cn('flex w-full items-center justify-center', tile, className)}
      aria-hidden="true"
    >
      <Icon className="size-1/3 max-h-16 max-w-16" strokeWidth={1.8} />
    </div>
  );
}

export const ages = (t: T, min: number, max: number) =>
  t.ages.replace('{min}', String(min)).replace('{max}', String(max));

/** Card frame shared by programs and courses: photo on top, the whole card is the link target. */
function CardShell({
  href,
  linkLabel,
  name,
  visual,
  overlay,
  children,
}: {
  href: string;
  linkLabel: string;
  name: string;
  visual: ReactNode;
  overlay?: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="group relative flex w-full flex-col overflow-hidden rounded-[1.75rem] bg-white ring-1 ring-line transition-[box-shadow,transform] duration-300 hover:-translate-y-1 hover:shadow-2xl hover:shadow-plum-900/10 focus-within:ring-2 focus-within:ring-plum-500">
      <div className="relative aspect-[16/10] overflow-hidden">
        <div className="size-full transition-transform duration-700 group-hover:scale-105">
          {visual}
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-violet-800/50 via-transparent"
        />
        {overlay ? (
          <div className="absolute inset-x-3 top-3 flex flex-wrap gap-2">{overlay}</div>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col p-5">
        {children}
        <Link
          href={href}
          className="mt-4 inline-flex items-center gap-1 self-start font-semibold text-plum-600 after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
        >
          {linkLabel}
          <span className="sr-only">: {name}</span>
          <ArrowLeft
            aria-hidden="true"
            className="size-4 transition-transform group-hover:-translate-x-1 ltr:rotate-180 ltr:group-hover:translate-x-1"
          />
        </Link>
      </div>
    </article>
  );
}

const onPhoto =
  'rounded-full bg-white/90 px-3 py-1 text-sm font-semibold text-plum-700 backdrop-blur';

export function ProgramCard({ p, t, lang }: { p: ProgramCardData; t: T; lang: Locale }) {
  return (
    <CardShell
      href={`/${lang}/programs/${p.slug}`}
      linkLabel={t.details}
      name={tr(p.name, lang)}
      visual={
        <CatalogVisual
          field={p.field}
          imageId={p.imageId}
          cover={programCover(p.slug)}
          alt=""
          className="size-full"
        />
      }
      overlay={
        <>
          <span className={onPhoto}>{t.fields[p.field]}</span>
          {p.isNew ? (
            <span className="rounded-full bg-sun-400 px-3 py-1 text-sm font-semibold text-plum-900">
              {t.newBadge}
            </span>
          ) : null}
        </>
      }
    >
      <div className="flex flex-wrap gap-2">
        <Badge tone="sky">{ages(t, p.ageMin, p.ageMax)}</Badge>
        {p.level !== 'ALL_LEVELS' ? <Badge tone="neutral">{t.levels[p.level]}</Badge> : null}
      </div>
      <h3 className="font-play mt-3 text-2xl font-bold">{tr(p.name, lang)}</h3>
      <p className="mt-2 line-clamp-3 flex-1 text-ink-soft">{tr(p.summary, lang)}</p>
    </CardShell>
  );
}

const AVAILABILITY_TONE: Record<Availability, 'success' | 'sun' | 'warning' | 'neutral'> = {
  open: 'success',
  upcoming: 'sun',
  full: 'warning',
  closed: 'neutral',
};

/** Registration state of a course or cohort; `null` means no dates are published yet. */
export function AvailabilityBadge({ t, value }: { t: T; value: Availability | null }) {
  return (
    <Badge tone={value ? AVAILABILITY_TONE[value] : 'neutral'}>
      {t.availability[value ?? 'none']}
    </Badge>
  );
}

export function CourseCard({ c, t, lang }: { c: CourseCardData; t: T; lang: Locale }) {
  return (
    <CardShell
      href={`/${lang}/courses/${c.slug}`}
      linkLabel={t.details}
      name={tr(c.name, lang)}
      visual={
        <CatalogVisual
          field={c.program.field}
          imageId={c.imageId}
          cover={programCover(c.program.slug)}
          alt=""
          className="size-full"
        />
      }
      overlay={<span className={onPhoto}>{tr(c.program.name, lang)}</span>}
    >
      <h3 className="font-play text-2xl font-bold">{tr(c.name, lang)}</h3>
      <div className="mt-3 flex flex-wrap gap-2">
        <Badge tone="sky">{ages(t, c.ageMin, c.ageMax)}</Badge>
        <Badge tone="neutral">{t.levels[c.level]}</Badge>
        <Badge tone="blue">{t.modes[c.deliveryMode]}</Badge>
      </div>
      <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
        <AvailabilityBadge t={t} value={c.availability} />
        {c.nextStartsAt ? (
          <span className="text-ink-muted">
            {t.nextStart.replace('{date}', formatDate(c.nextStartsAt, lang))}
          </span>
        ) : null}
      </p>
      <p className="mt-3 line-clamp-2 flex-1 text-ink-soft">{tr(c.summary, lang)}</p>
      <dl className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-line pt-3 text-sm">
        <div className="text-ink-muted">
          <dt className="sr-only">{t.courses.facts}</dt>
          <dd>
            {t.courses.sessions.replace('{n}', String(c.sessionsCount))} ·{' '}
            {t.courses.weeks.replace('{n}', String(c.durationWeeks))}
          </dd>
        </div>
        <div>
          <dt className="sr-only">{t.courses.price}</dt>
          <dd className="font-play text-2xl font-bold text-plum-700">
            {c.priceHalalas ? formatSar(c.priceHalalas, lang) : t.courses.free}
          </dd>
        </div>
      </dl>
    </CardShell>
  );
}

/**
 * Filter bar as a plain GET form: works without JavaScript, every result has a shareable URL,
 * and the back button behaves as expected.
 */
export function FilterBar({
  t,
  basePath,
  filters,
  withMode,
}: {
  t: T;
  basePath: string;
  filters: CatalogFilters;
  withMode?: boolean;
}) {
  const f = t.filters;
  const active = Object.entries(filters).some(([k, v]) => v && k !== 'sort');
  const select = (name: keyof CatalogFilters, label: string, options: [string, string][]) => (
    <label className="flex flex-col gap-1 text-sm font-medium">
      {label}
      <Select name={name} defaultValue={filters[name] ?? ''}>
        <option value="">{f.any}</option>
        {options.map(([v, l]) => (
          <option key={v} value={v}>
            {l}
          </option>
        ))}
      </Select>
    </label>
  );

  return (
    <form
      method="get"
      action={basePath}
      role="search"
      aria-label={f.label}
      className="rounded-card border border-line bg-white p-4"
    >
      <div
        className={`grid gap-3 sm:grid-cols-2 ${withMode ? 'lg:grid-cols-[2fr_repeat(5,1fr)]' : 'lg:grid-cols-[2fr_repeat(4,1fr)]'}`}
      >
        <label className="flex flex-col gap-1 text-sm font-medium sm:col-span-2 lg:col-span-1">
          {f.search}
          <Input
            name="q"
            type="search"
            defaultValue={filters.q}
            placeholder={f.searchPlaceholder}
            maxLength={80}
          />
        </label>
        {select(
          'field',
          f.field,
          INTERESTS.map((k) => [k, t.fields[k]]),
        )}
        {select(
          'age',
          f.age,
          AGE_GROUPS.map((a) => [a, f.ageBands[a]]),
        )}
        {withMode
          ? select(
              'mode',
              f.mode,
              DELIVERY_MODES.map((m) => [m, t.modes[m]]),
            )
          : select(
              'level',
              f.level,
              LEVELS.map((l) => [l, t.levels[l]]),
            )}
        {withMode
          ? select(
              'availability',
              f.availability,
              AVAILABILITIES.map((a) => [a, t.availability[a]]),
            )
          : null}
        <label className="flex flex-col gap-1 text-sm font-medium">
          {f.sort}
          <Select name="sort" defaultValue={filters.sort ?? 'featured'}>
            {(['featured', 'name', 'newest'] as const).map((s) => (
              <option key={s} value={s}>
                {f.sorts[s]}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm">
          {f.apply}
        </Button>
        {active ? (
          <Link href={basePath} className="text-sm font-medium text-blue-600 hover:underline">
            {f.reset}
          </Link>
        ) : null}
      </div>
    </form>
  );
}
