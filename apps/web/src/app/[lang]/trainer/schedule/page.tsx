import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { TeachSession } from '@masaqy/contracts';
import { buttonVariants } from '@masaqy/ui';
import { SessionRow } from '@/components/trainer/session-row';
import { formatDay, saudiDayOf, saudiWeek } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ week?: string }> };

/** The trainer's week, Sunday to Saturday in Saudi time, with links to the weeks around it. */
export default async function TrainerSchedule({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const raw = Number((await searchParams).week ?? 0);
  const offset = Number.isInteger(raw) && Math.abs(raw) <= 52 ? raw : 0;
  const week = saudiWeek(offset);
  const [dict, res] = await Promise.all([
    getDictionary(lang),
    asStaff<TeachSession[]>(
      `/teach/schedule?from=${encodeURIComponent(week.from)}&to=${encodeURIComponent(week.to)}`,
    ),
  ]);
  const t = dict.trainer;
  const sessions = res.ok ? res.data : [];
  const byDay = new Map<string, TeachSession[]>();
  for (const s of sessions) {
    const d = saudiDayOf(s.startsAt);
    byDay.set(d, [...(byDay.get(d) ?? []), s]);
  }
  const link = (n: number) => `/${lang}/trainer/schedule${n ? `?week=${n}` : ''}`;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-plum-700">{t.schedule.title}</h1>
          <p className="text-ink-soft">
            {t.schedule.week
              .replace('{from}', formatDay(week.days[0]!, lang))
              .replace('{to}', formatDay(week.days[6]!, lang))}
          </p>
        </div>
        <nav aria-label={t.schedule.title} className="flex flex-wrap gap-2">
          <Link
            href={link(offset - 1)}
            className={buttonVariants({ size: 'sm', intent: 'outline' })}
          >
            {t.schedule.prev}
          </Link>
          {offset ? (
            <Link href={link(0)} className={buttonVariants({ size: 'sm', intent: 'soft' })}>
              {t.schedule.thisWeek}
            </Link>
          ) : null}
          <Link
            href={link(offset + 1)}
            className={buttonVariants({ size: 'sm', intent: 'outline' })}
          >
            {t.schedule.next}
          </Link>
        </nav>
      </header>

      {sessions.length ? (
        <ol className="space-y-5">
          {week.days
            .filter((d) => byDay.has(d))
            .map((d) => (
              <li key={d} className="space-y-2">
                <h2 className="font-bold text-ink-soft">{formatDay(d, lang)}</h2>
                <ul className="space-y-2">
                  {byDay.get(d)!.map((s) => (
                    <li key={s.id}>
                      <SessionRow s={s} t={t} lang={lang} />
                    </li>
                  ))}
                </ul>
              </li>
            ))}
        </ol>
      ) : (
        <p className="rounded-xl bg-paper p-4 text-ink-soft">{t.schedule.none}</p>
      )}
    </div>
  );
}
