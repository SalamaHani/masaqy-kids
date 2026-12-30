import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { LearnerLesson, LearnerQuiz } from '@masaqy/contracts';
import { Badge, Button, buttonVariants, Card } from '@masaqy/ui';
import { RichText } from '@/components/cms/sections';
import { LessonVideo } from '@/components/kids/lesson-video';
import { QuizPlayer } from '@/components/kids/quiz-player';
import { tr } from '@/lib/cms';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale, type Dictionary, type Locale } from '@/lib/i18n';
import { asChild } from '@/lib/session';
import { completeLessonAction } from '../../actions';

type Props = { params: Promise<{ lang: string; slug: string; lessonId: string }> };

/** The lesson's main content, by type. Files stream through our own origin only. */
function LessonContent({
  x,
  l,
  lang,
}: {
  x: LearnerLesson;
  l: Dictionary['kids']['learn'];
  lang: Locale;
}) {
  const src = `/api/learn/files/${x.id}`;
  const media = x.file?.mime ?? '';
  if (x.type === 'VIDEO' || media.startsWith('video/')) {
    return (
      <LessonVideo lessonId={x.id} src={src} startAt={x.positionSec} fallback={l.videoFallback} />
    );
  }
  if (x.type === 'FILE' && x.file) {
    if (media.startsWith('image/')) {
      return <img src={src} alt={tr(x.title, lang)} className="w-full rounded-2xl" />;
    }
    if (media.startsWith('audio/'))
      return <audio controls preload="metadata" src={src} className="w-full" />;
    return (
      <a href={src} target="_blank" rel="noopener" className={buttonVariants({ size: 'lg' })}>
        {l.openFile}: {x.file.name}
      </a>
    );
  }
  if (x.type === 'LIVE' && x.liveUrl) {
    return (
      <div className="space-y-3">
        {x.liveAt ? (
          <p className="text-lg font-semibold">
            {l.liveAt.replace('{date}', formatDateTime(x.liveAt, lang))}
          </p>
        ) : null}
        {/* the only link that leaves the kids space: an allow-listed meeting host, checked by the service */}
        <a
          href={x.liveUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={buttonVariants({ size: 'lg' })}
        >
          {l.joinLive}
        </a>
        <p className="text-ink-soft">{l.liveNote}</p>
      </div>
    );
  }
  return null;
}

export default async function KidsLesson({ params }: Props) {
  const { lang, slug, lessonId } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(lessonId)) notFound();
  const [dict, res] = await Promise.all([
    getDictionary(lang),
    asChild<LearnerLesson>(`/learn/lessons/${lessonId}`),
  ]);
  if (!res.ok || res.data.courseSlug !== slug) notFound();
  const quizRes =
    res.ok && res.data.type === 'QUIZ'
      ? await asChild<LearnerQuiz>(`/learn/lessons/${lessonId}/quiz`)
      : null;
  const quiz = quizRes?.ok ? quizRes.data : null;
  const x = res.data;
  const l = dict.kids.learn;
  const body = tr(x.body, lang);

  return (
    <article className="space-y-6">
      <Link
        href={`/${lang}/kids/learn/${slug}`}
        className="text-lg font-semibold text-blue-600 hover:underline"
      >
        {l.toCourse}
      </Link>
      <Card tone="play" padding="lg" className="space-y-3">
        <p className="text-lg text-ink-soft">{tr(x.module.title, lang)}</p>
        <h1 className="font-play text-4xl font-bold text-plum-700">{tr(x.title, lang)}</h1>
        <div className="flex flex-wrap gap-2">
          <Badge tone="sky">{dict.lessonTypes[x.type]}</Badge>
          {x.durationMinutes ? (
            <Badge tone="neutral">{l.minutes.replace('{n}', String(x.durationMinutes))}</Badge>
          ) : null}
        </div>
      </Card>

      {body || x.type !== 'QUIZ' ? (
        <Card padding="lg" className="space-y-6">
          <LessonContent x={x} l={l} lang={lang} />
          {body ? <RichText text={body} className="max-w-[65ch] text-xl leading-relaxed" /> : null}
        </Card>
      ) : null}

      {x.type === 'QUIZ' ? (
        quiz ? (
          <QuizPlayer
            quiz={quiz}
            t={dict.kids.quiz}
            lang={lang}
            next={
              x.nextLessonId
                ? { href: `/${lang}/kids/learn/${slug}/${x.nextLessonId}`, label: l.next }
                : null
            }
          />
        ) : (
          <Card padding="lg" className="text-center text-ink-soft">
            {dict.kids.quiz.notReady}
          </Card>
        )
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-4">
        {x.previousLessonId ? (
          <Link
            href={`/${lang}/kids/learn/${slug}/${x.previousLessonId}`}
            className={buttonVariants({ size: 'lg', intent: 'outline' })}
          >
            {l.previous}
          </Link>
        ) : (
          <span />
        )}
        {x.status === 'COMPLETED' ? (
          <div className="flex flex-wrap items-center gap-4">
            <p role="status" className="text-lg font-bold text-success">
              {l.completed}
            </p>
            {x.nextLessonId ? (
              <Link
                href={`/${lang}/kids/learn/${slug}/${x.nextLessonId}`}
                className={buttonVariants({ size: 'lg' })}
              >
                {l.next}
              </Link>
            ) : null}
          </div>
        ) : x.type === 'QUIZ' ? null : (
          <form action={completeLessonAction}>
            <input type="hidden" name="lang" value={lang} />
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="lessonId" value={x.id} />
            <Button type="submit" size="lg">
              {l.done}
            </Button>
          </form>
        )}
      </div>
    </article>
  );
}
