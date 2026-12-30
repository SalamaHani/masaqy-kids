import Link from 'next/link';
import {
  BookOpenCheck,
  Clock3,
  Compass,
  Flame,
  GraduationCap,
  Medal,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import type { AchievementKey, AchievementState } from '@masaqy/contracts';
import { cn, Progress } from '@masaqy/ui';
import { formatDate } from '@/lib/datetime';
import type { Dictionary, Locale } from '@/lib/i18n';

/** Menu inside the kids space. Every link stays in the space (requirements §6.4). */
export function KidsNav({
  t,
  lang,
  current,
}: {
  t: Dictionary['kids']['nav'];
  lang: Locale;
  current: 'home' | 'center' | 'achievements' | 'projects';
}) {
  const items = [
    { key: 'home', href: `/${lang}/kids`, label: t.home },
    { key: 'center', href: `/${lang}/kids/center`, label: t.center },
    { key: 'achievements', href: `/${lang}/kids/achievements`, label: t.achievements },
    { key: 'projects', href: `/${lang}/kids/projects`, label: t.projects },
  ] as const;
  return (
    <nav aria-label={t.label}>
      <ul className="flex flex-wrap gap-3">
        {items.map((i) => (
          <li key={i.key}>
            <Link
              href={i.href}
              aria-current={i.key === current ? 'page' : undefined}
              className={cn(
                'inline-flex min-h-12 items-center rounded-full px-5 text-lg font-semibold ring-1 ring-line',
                i.key === current
                  ? 'bg-plum-600 text-white ring-plum-600'
                  : 'bg-white text-plum-700 hover:ring-plum-300',
              )}
            >
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

const ICONS: Record<AchievementKey, LucideIcon> = {
  'first-lesson': Sparkles,
  'five-lessons': BookOpenCheck,
  'twenty-lessons': Medal,
  'hour-of-learning': Clock3,
  'first-course': GraduationCap,
  'three-day-streak': Flame,
  'two-fields': Compass,
};

/** One achievement: bright when earned, quiet with a progress bar when not yet. */
export function AchievementBadge({
  a,
  t,
  lang,
  compact,
}: {
  a: AchievementState;
  t: Dictionary['kids']['achievements'];
  lang: Locale;
  compact?: boolean;
}) {
  const Icon = ICONS[a.key];
  const item = t.items[a.key];
  return (
    <div
      className={cn(
        'flex items-center gap-4 rounded-2xl p-4 ring-1',
        a.earned ? 'bg-sun-300/40 ring-sun-300' : 'bg-white ring-line',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex size-14 shrink-0 items-center justify-center rounded-full',
          a.earned ? 'bg-sun-300 text-sun-700' : 'bg-line text-ink-muted',
        )}
      >
        <Icon className="size-7" strokeWidth={2} />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="font-play text-xl font-bold">{item.name}</p>
        {compact ? null : <p className="text-ink-soft">{item.body}</p>}
        {a.earned ? (
          <p className="text-sm font-medium text-sun-700">
            {t.earned.replace('{date}', formatDate(a.earnedAt, lang))}
          </p>
        ) : (
          <div className="space-y-1">
            <p className="text-sm text-ink-muted">
              {t.locked} ·{' '}
              {t.progress
                .replace('{current}', String(a.current))
                .replace('{target}', String(a.target))}
            </p>
            <Progress
              value={(a.current / a.target) * 100}
              label={`${item.name}: ${t.progress.replace('{current}', String(a.current)).replace('{target}', String(a.target))}`}
            />
          </div>
        )}
      </div>
    </div>
  );
}
