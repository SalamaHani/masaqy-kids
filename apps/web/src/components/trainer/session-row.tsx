import Link from 'next/link';
import type { TeachSession } from '@masaqy/contracts';
import { Badge, buttonVariants, cn } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { formatTime } from '@/lib/datetime';
import type { Dictionary, Locale } from '@/lib/i18n';

/** One class session in a list: course, time, how many children are marked, and the attendance link. */
export function SessionRow({
  s,
  t,
  lang,
  now = Date.now(),
}: {
  s: TeachSession;
  t: Dictionary['trainer'];
  lang: Locale;
  now?: number;
}) {
  const started = new Date(s.startsAt).getTime() - 30 * 60_000 <= now;
  const complete = s.students > 0 && s.marked === s.students;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-white p-4">
      <div className="space-y-1">
        <p className="font-semibold">
          {t.session.replace('{course}', tr(s.courseName, lang)).replace('{n}', String(s.index))}
        </p>
        <p className="text-sm text-ink-muted">
          <time dateTime={s.startsAt}>{formatTime(s.startsAt, lang)}</time> ·{' '}
          {t.minutes.replace('{n}', String(s.minutes))}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {started ? (
          <Badge tone={complete ? 'success' : 'sun'}>
            {t.marked
              .replace('{marked}', String(s.marked))
              .replace('{students}', String(s.students))}
          </Badge>
        ) : null}
        <Link
          href={`/${lang}/trainer/sessions/${s.id}`}
          className={cn(
            buttonVariants({ size: 'sm', intent: started && !complete ? 'primary' : 'outline' }),
          )}
        >
          {started && !complete ? t.takeAttendance : t.viewAttendance}
        </Link>
      </div>
    </div>
  );
}
