import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { TeachCohort, TeachSession } from '@masaqy/contracts';
import { Badge, Progress } from '@masaqy/ui';
import { SessionRow } from '@/components/trainer/session-row';
import { tr } from '@/lib/cms';
import { formatDateTime, saudiDayOf, saudiWeek } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff, currentUser } from '@/lib/session';

/** The trainer's home: today's sessions and every group they teach. */
export default async function TrainerHome({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const week = saudiWeek(0);
  const [dict, me, cohorts, sessions] = await Promise.all([
    getDictionary(lang),
    currentUser(),
    asStaff<TeachCohort[]>('/teach/cohorts'),
    asStaff<TeachSession[]>(
      `/teach/schedule?from=${encodeURIComponent(week.from)}&to=${encodeURIComponent(week.to)}`,
    ),
  ]);
  const t = dict.trainer;
  const today = saudiDayOf(new Date());
  const todays = (sessions.ok ? sessions.data : []).filter((s) => saudiDayOf(s.startsAt) === today);
  const groups = cohorts.ok ? cohorts.data : [];

  return (
    <div className="space-y-8">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">
          {t.home.hello.replace('{name}', me?.name ?? '')}
        </h1>
        <p className="text-ink-soft">{t.home.intro}</p>
      </header>

      <section aria-labelledby="today" className="space-y-3">
        <h2 id="today" className="text-lg font-bold">
          {t.home.today}
        </h2>
        {todays.length ? (
          <ul className="space-y-3">
            {todays.map((s) => (
              <li key={s.id}>
                <SessionRow s={s} t={t} lang={lang} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-muted">{t.home.noToday}</p>
        )}
      </section>

      <section aria-labelledby="groups" className="space-y-3">
        <h2 id="groups" className="text-lg font-bold">
          {t.home.groups}
        </h2>
        {groups.length ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {groups.map((c) => (
              <li key={c.id}>
                <Link
                  href={`/${lang}/trainer/groups/${c.id}`}
                  className="flex h-full flex-col gap-3 rounded-card border border-line bg-white p-5 hover:border-plum-300 hover:shadow-md"
                >
                  <span className="text-sm text-ink-muted">{tr(c.programName, lang)}</span>
                  <span className="text-lg font-bold text-plum-700">{tr(c.courseName, lang)}</span>
                  <span className="flex flex-wrap gap-2 text-sm">
                    <Badge tone="sky">{t.home.students.replace('{n}', String(c.students))}</Badge>
                    {c.toReview ? (
                      <Badge tone="sun">{t.home.toReview.replace('{n}', String(c.toReview))}</Badge>
                    ) : null}
                    {c.status === 'CANCELLED' ? (
                      <Badge tone="warning">{t.home.cancelled}</Badge>
                    ) : null}
                  </span>
                  <span className="text-sm text-ink-soft">
                    {c.nextSession
                      ? t.home.next.replace('{date}', formatDateTime(c.nextSession.startsAt, lang))
                      : t.home.noNext}
                  </span>
                  <span className="mt-auto space-y-1">
                    <span className="block text-xs text-ink-muted">
                      {t.home.sessionsDone
                        .replace('{done}', String(c.sessionsDone))
                        .replace('{total}', String(c.sessionsCount))}
                    </span>
                    <Progress
                      value={c.sessionsCount ? (c.sessionsDone / c.sessionsCount) * 100 : 0}
                      label={t.home.sessionsDone
                        .replace('{done}', String(c.sessionsDone))
                        .replace('{total}', String(c.sessionsCount))}
                    />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-paper p-4 text-ink-soft">{t.home.noGroups}</p>
        )}
      </section>
    </div>
  );
}
