'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { StoryView } from '@masaqy/contracts';
import { cn } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import { SceneView } from '../scene';
import {
  BigButton,
  Feedback,
  fill,
  ListenButton,
  pick,
  Stars,
  useGame,
  useSound,
  type GamesT,
} from './game-kit';

type StoriesT = Dictionary['kids']['stories'];

/** Smart Stories (§5.8): pictures and text, read aloud on request, choices, then simple questions. */
export function StoryReader({
  story,
  t,
  g,
  lang,
  backHref,
}: {
  story: StoryView;
  t: StoriesT;
  g: GamesT;
  lang: Locale;
  backHref: string;
}) {
  const { pages, questions } = story.content;
  const game = useGame('smart-stories', story.result ? [story.result] : []);
  const sound = useSound();
  const [pageId, setPageId] = useState(pages[0]!.id);
  const [stage, setStage] = useState<'read' | 'questions' | 'done'>('read');
  const [qi, setQi] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [stars, setStars] = useState(0);
  const heading = useRef<HTMLHeadingElement & HTMLParagraphElement>(null);

  const index = pages.findIndex((p) => p.id === pageId);
  const page = pages[index]!;
  const isLast = page.end || (!page.choices?.length && index === pages.length - 1);

  // move focus for screen readers when the page changes, not on the first load
  const shown = useRef(`${pageId}|${stage}|${qi}`);
  useEffect(() => {
    const now = `${pageId}|${stage}|${qi}`;
    if (now === shown.current) return;
    shown.current = now;
    heading.current?.focus();
  }, [pageId, stage, qi]);

  function go(id: string) {
    game.touch();
    sound.play('flip');
    setPageId(id);
  }
  function finish(right: number) {
    const total = questions.length;
    const s = !total || right === total ? 3 : right * 2 >= total ? 2 : 1;
    setStars(s);
    setStage('done');
    sound.play('win');
    void game.save(story.id, s, right);
  }
  function endStory() {
    game.touch();
    if (questions.length) {
      setStage('questions');
      setQi(0);
      setCorrect(0);
      setPicked(null);
      setMsg(null);
    } else finish(0);
  }
  function answer(i: number) {
    if (picked !== null) return;
    const q = questions[qi]!;
    const ok = i === q.answer;
    setPicked(i);
    sound.play(ok ? 'good' : 'bad');
    setMsg({
      ok,
      text: ok ? pick(g.praise) : `${pick(g.retry.slice(1))} · ${q.options[q.answer]![lang]}`,
    });
    const right = correct + (ok ? 1 : 0);
    setCorrect(right);
    setTimeout(() => {
      setMsg(null);
      setPicked(null);
      if (qi + 1 < questions.length) setQi(qi + 1);
      else finish(right);
    }, 1400);
  }
  function restart() {
    setPageId(pages[0]!.id);
    setStage('read');
  }

  const top = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="font-play text-3xl font-bold text-plum-700">{story.title[lang]}</h1>
      <Link href={backHref} className="font-semibold text-blue-600 hover:underline">
        {t.back}
      </Link>
    </div>
  );

  if (stage === 'done')
    return (
      <div className="space-y-6">
        {top}
        <div className="space-y-4 rounded-[2rem] bg-white p-8 text-center shadow-lg ring-1 ring-line">
          <h2
            ref={heading}
            tabIndex={-1}
            className="font-play text-4xl font-bold text-plum-700 focus:outline-none"
          >
            {t.theEnd}
          </h2>
          <Stars n={stars} size="lg" label={fill(g.stars, { n: stars })} />
          {questions.length ? (
            <p className="text-lg">{fill(t.score, { n: correct, total: questions.length })}</p>
          ) : null}
          {game.saveFailed ? <p className="text-sm text-danger">{g.saveError}</p> : null}
          <div className="flex flex-wrap justify-center gap-3">
            <BigButton onClick={restart}>{t.readAgain}</BigButton>
            <Link
              href={backHref}
              className="inline-flex min-h-12 items-center rounded-2xl bg-white px-6 text-lg font-bold text-plum-700 ring-1 ring-line"
            >
              {t.back}
            </Link>
          </div>
        </div>
      </div>
    );

  if (stage === 'questions') {
    const q = questions[qi]!;
    return (
      <div className="space-y-6">
        {top}
        <section className="space-y-5 rounded-[2rem] bg-white p-6 ring-1 ring-line">
          <p className="font-semibold text-ink-muted">
            {t.questions} · {fill(t.question, { n: qi + 1, total: questions.length })}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <h2
              ref={heading}
              tabIndex={-1}
              className="flex-1 font-play text-2xl font-bold focus:outline-none"
            >
              {q.q[lang]}
            </h2>
            <ListenButton t={g} text={q.q[lang]} lang={lang} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {q.options.map((o, i) => (
              <button
                key={i}
                type="button"
                onClick={() => answer(i)}
                disabled={picked !== null}
                className={cn(
                  'min-h-14 rounded-2xl px-5 text-start text-lg font-bold ring-1 transition',
                  picked === null && 'bg-lilac-50 ring-line hover:ring-plum-300',
                  picked !== null && i === q.answer && 'bg-success-bg ring-2 ring-success',
                  picked === i && i !== q.answer && 'bg-sun-50 ring-2 ring-sun-500',
                )}
              >
                {o[lang]}
              </button>
            ))}
          </div>
          <Feedback msg={msg} />
        </section>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {top}
      <article className="overflow-hidden rounded-[2rem] bg-white shadow-lg ring-1 ring-line">
        <SceneView
          scene={page.scene}
          className="mx-auto block aspect-[8/5] max-h-[50vh] w-full bg-lilac-50"
        />
        <div className="space-y-5 p-6">
          <p ref={heading} tabIndex={-1} className="text-2xl leading-relaxed focus:outline-none">
            {page.text[lang]}
          </p>
          <div className="flex flex-wrap items-start gap-3">
            <ListenButton key={page.id} t={g} text={page.text[lang]} lang={lang} />
            {page.choices?.length ? (
              <section aria-labelledby="choose" className="w-full space-y-3">
                <h2 id="choose" className="font-play text-xl font-bold text-plum-700">
                  {t.choose}
                </h2>
                <div className="flex flex-wrap gap-3">
                  {page.choices.map((c) => (
                    <BigButton key={c.to + c.label.en} onClick={() => go(c.to)}>
                      {c.label[lang]}
                    </BigButton>
                  ))}
                </div>
              </section>
            ) : isLast ? (
              <BigButton onClick={endStory}>
                {questions.length ? t.toQuestions : t.theEnd}
              </BigButton>
            ) : (
              <BigButton onClick={() => go(pages[index + 1]!.id)}>{t.next}</BigButton>
            )}
          </div>
        </div>
      </article>
    </div>
  );
}
