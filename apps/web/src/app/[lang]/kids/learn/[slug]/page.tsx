import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { LearnerOutline } from '@masaqy/contracts';
import { Badge, buttonVariants, Card, Progress } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild } from '@/lib/session';

type Props = {
  params: Promise<{ lang: string; slug: string }>;
  searchParams: Promise<{ finished?: string }>;
};

/** A course's lessons, module by module, with what the child has done. */
export default async function KidsCourse({ params, searchParams }: Props) {
  const { lang, slug } = await params;
  if (!isLocale(lang) || !/^[a-z0-9-]{2,80}$/.test(slug)) notFound();
  const [dict, res, { finished }] = await Promise.all([
    getDictionary(lang),
    asChild<LearnerOutline>(`/learn/courses/${slug}`),
    searchParams,
  ]);
  if (!res.ok) notFound();
  const c = res.data;
  const l = dict.kids.learn;
  const allDone = c.totalLessons > 0 && c.completedLessons === c.totalLessons;

  return (
    <div className="space-y-6">
      <Link href={`/${lang}/kids`} className="text-lg font-semibold text-blue-600 hover:underline">
        {l.back}
      </Link>
      <Card tone="play" padding="lg" className="space-y-4">
        <h1 className="font-play text-4xl font-bold text-plum-700">{tr(c.course.name, lang)}</h1>
        <Progress value={c.progressPercent} label={l.progress} variant="play" />
        <p className="text-lg text-ink-soft">
          {l.lessonsDone
            .replace('{done}', String(c.completedLessons))
            .replace('{total}', String(c.totalLessons))}
        </p>
        {allDone || finished ? (
          <p role="status" className="font-play text-2xl font-bold text-success">
            {l.allDone}
          </p>
        ) : null}
        {c.nextLessonId ? (
          <Link
            href={`/${lang}/kids/learn/${slug}/${c.nextLessonId}`}
            className={buttonVariants({ size: 'lg' })}
          >
            {c.completedLessons ? l.continue : l.start}
          </Link>
        ) : null}
      </Card>

      {c.modules.length ? (
        c.modules.map((m) => (
          <section key={m.id} aria-labelledby={`m-${m.id}`} className="space-y-3">
            <h2 id={`m-${m.id}`} className="font-play text-2xl font-bold text-plum-700">
              {tr(m.title, lang)}
            </h2>
            {tr(m.summary, lang) ? <p className="text-ink-soft">{tr(m.summary, lang)}</p> : null}
            {/* a real sequence: lessons are meant to be done in this order */}
            <ol className="space-y-3">
              {m.lessons.map((x) => (
                <li key={x.id}>
                  <Link
                    href={`/${lang}/kids/learn/${slug}/${x.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 text-lg ring-1 ring-line hover:ring-plum-300"
                  >
                    <span className="font-semibold">{tr(x.title, lang)}</span>
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge tone="sky">{dict.lessonTypes[x.type]}</Badge>
                      {x.durationMinutes ? (
                        <span className="text-sm text-ink-muted">
                          {l.minutes.replace('{n}', String(x.durationMinutes))}
                        </span>
                      ) : null}
                      {x.status === 'COMPLETED' ? (
                        <Badge tone="success">{l.statusDone}</Badge>
                      ) : x.status === 'IN_PROGRESS' ? (
                        <Badge tone="sun">{l.statusStarted}</Badge>
                      ) : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          </section>
        ))
      ) : (
        <Card padding="lg" className="text-center text-ink-soft">
          {l.noLessons}
        </Card>
      )}
    </div>
  );
}
