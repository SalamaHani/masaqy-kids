import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Award, Palette } from 'lucide-react';
import type { CertificateView, LearnerAssignment, LearnerDashboard } from '@masaqy/contracts';
import { Button, buttonVariants, Card, Progress } from '@masaqy/ui';
import { CatalogVisual } from '@/components/catalog/catalog-ui';
import { KidIcon } from '@/components/kid-icon';
import { AssignmentStatus } from '@/components/kids/assignment-status';
import { AchievementBadge, KidsNav } from '@/components/kids/kids-ui';
import { tr } from '@/lib/cms';
import { formatDate, formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';
import { kidsExitAction } from './actions';

/**
 * Kids dashboard (requirements §6.4): welcome, where to continue, my courses, next classes,
 * this week, my numbers and achievements, and the way into the Smart Center (Step 18).
 */
export default async function KidsHome({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.kids.home;
  const l = dict.kids.learn;
  const d = dict.kids.dashboard;
  const child = await currentChild();
  if (!child) redirect(`/${lang}/kids/login`);
  const [res, assignmentsRes, certificatesRes] = await Promise.all([
    asChild<LearnerDashboard>('/learn/dashboard'),
    asChild<LearnerAssignment[]>('/learn/assignments'),
    asChild<CertificateView[]>('/learn/certificates'),
  ]);
  const certificates = certificatesRes.ok ? certificatesRes.data : [];
  const assignments = assignmentsRes.ok ? assignmentsRes.data : [];
  const data: LearnerDashboard | null = res.ok ? res.data : null;
  const courses = data?.courses ?? [];
  const earned = (data?.achievements ?? [])
    .filter((a) => a.earned)
    .sort((a, b) => (b.earnedAt ?? '').localeCompare(a.earnedAt ?? ''));
  const weekMax = Math.max(1, ...(data?.week ?? []).map((w) => w.lessons));
  const weekTotal = (data?.week ?? []).reduce((n, w) => n + w.lessons, 0);

  return (
    <div className="space-y-8">
      <KidsNav t={dict.kids.nav} lang={lang} current="home" />

      <Card tone="play" padding="lg" className="flex flex-wrap items-center gap-6">
        <KidIcon name={child.avatar} className="size-24" />
        <div className="min-w-0 flex-1 space-y-3">
          <h1 className="font-play text-4xl font-bold text-plum-700">
            {t.hello.replace('{name}', child.displayName)}
          </h1>
          {data?.continueLesson ? (
            <div className="space-y-2">
              <p className="text-ink-soft">
                {d.continueTitle}: <strong>{tr(data.continueLesson.title, lang)}</strong> ·{' '}
                {tr(data.continueLesson.courseName, lang)}
              </p>
              <Link
                href={`/${lang}/kids/learn/${data.continueLesson.courseSlug}/${data.continueLesson.lessonId}`}
                className={buttonVariants({ size: 'lg' })}
              >
                {d.continueCta}
              </Link>
            </div>
          ) : (
            <p className="text-ink-soft">{t.body}</p>
          )}
        </div>
      </Card>

      <Link
        href={`/${lang}/kids/center`}
        className="flex flex-wrap items-center gap-5 rounded-[1.75rem] bg-gradient-to-br from-plum-600 to-violet-800 p-6 text-white shadow-lg transition hover:shadow-xl"
      >
        <span className="grid size-16 place-items-center rounded-2xl bg-white/15">
          <Palette aria-hidden="true" className="size-9" />
        </span>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="block font-play text-2xl font-bold">{dict.kids.center.title}</span>
          <span className="block text-white/85">{dict.kids.center.lead}</span>
        </span>
        <span className="rounded-full bg-white px-5 py-2 font-bold text-plum-700">
          {dict.kids.center.play}
        </span>
      </Link>

      <section aria-labelledby="my-courses" className="space-y-4">
        <h2 id="my-courses" className="font-play text-3xl font-bold text-plum-700">
          {t.myCourses}
        </h2>
        {courses.length ? (
          <ul className="grid gap-5 md:grid-cols-2">
            {courses.map((c) => (
              <li key={c.enrollmentId}>
                <Card padding="lg" className="flex h-full flex-col gap-4">
                  <CatalogVisual
                    field={c.course.field}
                    imageId={null}
                    alt=""
                    className="aspect-[3/1]"
                  />
                  <h3 className="font-play text-2xl font-bold">{tr(c.course.name, lang)}</h3>
                  {c.startsAt && new Date(c.startsAt) > new Date() ? (
                    <p className="text-ink-soft">
                      {l.startsOn.replace('{date}', formatDate(c.startsAt, lang))}
                    </p>
                  ) : null}
                  <div className="space-y-2">
                    <Progress
                      value={c.progressPercent}
                      label={`${l.progress}: ${tr(c.course.name, lang)}`}
                      variant="play"
                    />
                    <p className="text-ink-soft">
                      {l.lessonsDone
                        .replace('{done}', String(c.completedLessons))
                        .replace('{total}', String(c.totalLessons))}
                    </p>
                  </div>
                  <div className="mt-auto flex flex-wrap gap-3">
                    {c.nextLessonId ? (
                      <Link
                        href={`/${lang}/kids/learn/${c.course.slug}/${c.nextLessonId}`}
                        className={buttonVariants({ size: 'lg' })}
                      >
                        {c.completedLessons ? l.continue : l.start}
                      </Link>
                    ) : null}
                    <Link
                      href={`/${lang}/kids/learn/${c.course.slug}`}
                      className={buttonVariants({ size: 'lg', intent: 'outline' })}
                    >
                      {c.nextLessonId ? l.open : l.review}
                    </Link>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <Card padding="lg" className="text-center text-ink-soft">
            {t.noCourses}
          </Card>
        )}
      </section>

      {certificates.length ? (
        <section aria-labelledby="certificates" className="space-y-4">
          <h2 id="certificates" className="font-play text-3xl font-bold text-plum-700">
            {dict.kids.certificates.title}
          </h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {certificates.map((c) => (
              <li key={c.id}>
                <a
                  href={`/api/learn/certificates/${c.id}`}
                  target="_blank"
                  rel="noopener"
                  className="flex h-full items-center gap-4 rounded-[1.75rem] bg-white p-5 ring-1 ring-line transition-shadow hover:shadow-lg hover:ring-plum-200"
                >
                  <Award aria-hidden="true" className="size-12 shrink-0 text-sun-400" />
                  <span className="space-y-1">
                    <span className="block font-play text-xl font-bold">
                      {dict.kids.certificates.course.replace('{course}', tr(c.courseName, lang))}
                    </span>
                    <span className="block text-sm text-ink-soft">
                      {formatDate(c.completedAt, lang)}
                    </span>
                    <span className="block font-semibold text-blue-600">
                      {dict.kids.certificates.open}
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {assignments.length ? (
        <section aria-labelledby="assignments" className="space-y-4">
          <h2 id="assignments" className="font-play text-3xl font-bold text-plum-700">
            {dict.kids.assignments.title}
          </h2>
          <ul className="grid gap-4 md:grid-cols-2">
            {assignments.slice(0, 6).map((a) => (
              <li key={a.id}>
                <Link
                  href={`/${lang}/kids/assignments/${a.id}`}
                  className="flex h-full flex-col gap-2 rounded-[1.75rem] bg-white p-5 ring-1 ring-line transition-shadow hover:shadow-lg hover:ring-plum-200"
                >
                  <span className="text-sm text-ink-muted">{tr(a.courseName, lang)}</span>
                  <span className="font-play text-xl font-bold">{tr(a.title, lang)}</span>
                  <span className="mt-auto flex flex-wrap items-center gap-2 text-sm">
                    <AssignmentStatus a={a} t={dict.kids.assignments} />
                    <span className="text-ink-soft">
                      {a.dueAt
                        ? dict.kids.assignments.due.replace('{date}', formatDateTime(a.dueAt, lang))
                        : dict.kids.assignments.noDue}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data ? (
        <div className="grid gap-5 md:grid-cols-2">
          {data.nextSessions.length ? (
            <section aria-labelledby="next-class">
              <Card padding="lg" className="h-full space-y-3">
                <h2 id="next-class" className="font-play text-2xl font-bold text-plum-700">
                  {data.nextSessions.length > 1 ? d.nextClasses : d.nextClass}
                </h2>
                <ul className="space-y-3">
                  {data.nextSessions.map((s) => (
                    <li key={s.startsAt + s.courseSlug} className="rounded-2xl bg-sky-200/50 p-3">
                      <p className="text-lg font-semibold">{formatDateTime(s.startsAt, lang)}</p>
                      <p className="text-ink-soft">
                        {tr(s.courseName, lang)} · {d.minutes.replace('{n}', String(s.minutes))}
                      </p>
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ) : null}

          <section aria-labelledby="week">
            <Card padding="lg" className="h-full space-y-4">
              <h2 id="week" className="font-play text-2xl font-bold text-plum-700">
                {d.week}
              </h2>
              {/* a real sequence of days; read as a list by screen readers */}
              <ol className="flex h-40 items-end gap-2">
                {data.week.map((w) => {
                  const name = dict.weekdays[new Date(`${w.day}T00:00:00Z`).getUTCDay()]!;
                  return (
                    <li
                      key={w.day}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                    >
                      <span className="sr-only">
                        {d.weekDay.replace('{day}', name).replace('{n}', String(w.lessons))}
                      </span>
                      <span aria-hidden="true" className="text-sm font-semibold">
                        {w.lessons || ''}
                      </span>
                      <span
                        aria-hidden="true"
                        className="w-full rounded-t-xl bg-blue-500"
                        style={{
                          height: `${Math.max(4, (w.lessons / weekMax) * 100)}%`,
                          opacity: w.lessons ? 1 : 0.2,
                        }}
                      />
                      <span aria-hidden="true" className="text-xs text-ink-muted">
                        {name.slice(0, 3)}
                      </span>
                    </li>
                  );
                })}
              </ol>
              {weekTotal ? null : <p className="text-ink-soft">{d.weekEmpty}</p>}
            </Card>
          </section>
        </div>
      ) : null}

      {data ? (
        <section aria-labelledby="stats" className="space-y-4">
          <h2 id="stats" className="font-play text-3xl font-bold text-plum-700">
            {d.stats}
          </h2>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {(
              [
                [data.stats.lessonsCompleted, d.lessons],
                [data.stats.coursesCompleted, d.courses],
                [data.stats.minutesLearned, d.learned],
                [data.stats.currentStreak, d.streak],
              ] as const
            ).map(([n, label]) => (
              <div
                key={label}
                className="flex flex-col-reverse rounded-2xl bg-white p-4 text-center ring-1 ring-line"
              >
                <dt className="text-ink-soft">{label}</dt>
                <dd className="font-play text-4xl font-bold text-plum-700">{n}</dd>
              </div>
            ))}
          </dl>
        </section>
      ) : null}

      {data ? (
        <section aria-labelledby="achievements" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="achievements" className="font-play text-3xl font-bold text-plum-700">
                {d.achievements}
              </h2>
              <p className="text-ink-soft">
                {d.achievementsCount
                  .replace('{n}', String(earned.length))
                  .replace('{total}', String(data.achievements.length))}
              </p>
            </div>
            <Link
              href={`/${lang}/kids/achievements`}
              className={buttonVariants({ intent: 'outline' })}
            >
              {d.seeAll}
            </Link>
          </div>
          {earned.length ? (
            <ul className="grid gap-4 md:grid-cols-3">
              {earned.slice(0, 3).map((a) => (
                <li key={a.key}>
                  <AchievementBadge a={a} t={dict.kids.achievements} lang={lang} compact />
                </li>
              ))}
            </ul>
          ) : (
            <Card padding="lg" className="text-center text-ink-soft">
              {d.noneYet}
            </Card>
          )}
        </section>
      ) : null}

      <form action={kidsExitAction} className="text-center">
        <input type="hidden" name="lang" value={lang} />
        <Button type="submit" intent="outline" size="lg">
          {t.exit}
        </Button>
      </form>
    </div>
  );
}
