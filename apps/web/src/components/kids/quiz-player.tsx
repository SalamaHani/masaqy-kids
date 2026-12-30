'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useActionState, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, CheckCircle2, XCircle } from 'lucide-react';
import type {
  Answer,
  AttemptResult,
  LearnerQuestion,
  LearnerQuiz,
  Localized,
} from '@masaqy/contracts';
import { Button, buttonVariants, Card, cn, Input, Progress, Select } from '@masaqy/ui';
import { submitQuizAction, type QuizActionState } from '@/app/[lang]/kids/learn/actions';
import type { Dictionary, Locale } from '@/lib/i18n';

type T = Dictionary['kids']['quiz'];
const tr = (l: Localized, lang: Locale) => l[lang] || l.ar;

function blank(q: LearnerQuestion): Answer {
  const c = q.content;
  switch (c.kind) {
    case 'SINGLE':
      return { kind: 'SINGLE', optionId: null };
    case 'MULTIPLE':
      return { kind: 'MULTIPLE', optionIds: [] };
    case 'MATCHING':
      return { kind: 'MATCHING', matches: {} };
    case 'ORDERING':
      return { kind: 'ORDERING', order: c.items.map((i) => i.id) };
    case 'SHORT':
      return { kind: 'SHORT', text: '' };
  }
}

/** The right answer in words, from the choices the child already has. */
function describe(q: LearnerQuestion, expected: Answer, lang: Locale): string {
  const c = q.content;
  const byId = (list: { id: string; text: Localized }[], id: string) =>
    tr(list.find((o) => o.id === id)?.text ?? { ar: '', en: '' }, lang);
  if (expected.kind === 'SHORT') return expected.text;
  if (
    (c.kind === 'SINGLE' || c.kind === 'MULTIPLE') &&
    (expected.kind === 'SINGLE' || expected.kind === 'MULTIPLE')
  ) {
    const ids = expected.kind === 'SINGLE' ? [expected.optionId ?? ''] : expected.optionIds;
    return ids.map((id) => byId(c.options, id)).join('، ');
  }
  if (c.kind === 'MATCHING' && expected.kind === 'MATCHING') {
    return c.left
      .map((l) => `${tr(l.text, lang)} ← ${byId(c.right, expected.matches[l.id] ?? '')}`)
      .join(' · ');
  }
  if (c.kind === 'ORDERING' && expected.kind === 'ORDERING') {
    return expected.order.map((id) => byId(c.items, id)).join(' ← ');
  }
  return '';
}

function QuestionInput({
  q,
  value,
  onChange,
  t,
  lang,
  disabled,
}: {
  q: LearnerQuestion;
  value: Answer;
  onChange: (a: Answer) => void;
  t: T;
  lang: Locale;
  disabled: boolean;
}) {
  const c = q.content;
  if (
    (c.kind === 'SINGLE' || c.kind === 'MULTIPLE') &&
    (value.kind === 'SINGLE' || value.kind === 'MULTIPLE')
  ) {
    const multi = c.kind === 'MULTIPLE';
    const chosen = value.kind === 'SINGLE' ? [value.optionId] : value.optionIds;
    return (
      <fieldset disabled={disabled}>
        <legend className="mb-3 text-ink-soft">{multi ? t.chooseMany : t.chooseOne}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          {c.options.map((o) => {
            const on = chosen.includes(o.id);
            return (
              <label
                key={o.id}
                className={cn(
                  'flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl p-4 text-lg ring-2 transition-colors',
                  on ? 'bg-plum-50 ring-plum-500' : 'bg-white ring-line hover:ring-plum-200',
                )}
              >
                <input
                  type={multi ? 'checkbox' : 'radio'}
                  name={q.id}
                  checked={on}
                  onChange={() =>
                    onChange(
                      multi
                        ? {
                            kind: 'MULTIPLE',
                            optionIds: on
                              ? (value as { optionIds: string[] }).optionIds.filter(
                                  (x) => x !== o.id,
                                )
                              : [...(value as { optionIds: string[] }).optionIds, o.id],
                          }
                        : { kind: 'SINGLE', optionId: o.id },
                    )
                  }
                  className="size-5 accent-plum-600"
                />
                {tr(o.text, lang)}
              </label>
            );
          })}
        </div>
      </fieldset>
    );
  }
  if (c.kind === 'MATCHING' && value.kind === 'MATCHING') {
    return (
      <fieldset disabled={disabled}>
        <legend className="mb-3 text-ink-soft">{t.match}</legend>
        <div className="space-y-3">
          {c.left.map((l) => (
            <label
              key={l.id}
              className="grid items-center gap-3 rounded-2xl bg-white p-4 ring-1 ring-line sm:grid-cols-2"
            >
              <span className="text-lg font-semibold">{tr(l.text, lang)}</span>
              <Select
                value={value.matches[l.id] ?? ''}
                onChange={(e) =>
                  onChange({
                    kind: 'MATCHING',
                    matches: { ...value.matches, [l.id]: e.target.value },
                  })
                }
              >
                <option value="">{t.matchPick}</option>
                {c.right.map((r) => (
                  <option key={r.id} value={r.id}>
                    {tr(r.text, lang)}
                  </option>
                ))}
              </Select>
            </label>
          ))}
        </div>
      </fieldset>
    );
  }
  if (c.kind === 'ORDERING' && value.kind === 'ORDERING') {
    const move = (i: number, step: number) => {
      const order = [...value.order];
      const j = i + step;
      if (j < 0 || j >= order.length) return;
      [order[i], order[j]] = [order[j]!, order[i]!];
      onChange({ kind: 'ORDERING', order });
    };
    return (
      <fieldset disabled={disabled}>
        <legend className="mb-3 text-ink-soft">{t.order}</legend>
        {/* buttons, not drag and drop: they work with touch, mouse and keyboard alike */}
        <ol className="space-y-2">
          {value.order.map((id, i) => {
            const item = c.items.find((x) => x.id === id);
            return (
              <li
                key={id}
                className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line"
              >
                <span className="font-play flex size-9 items-center justify-center rounded-full bg-plum-600 text-white">
                  {i + 1}
                </span>
                <span className="flex-1 text-lg">{item ? tr(item.text, lang) : ''}</span>
                <button
                  type="button"
                  onClick={() => move(i, -1)}
                  disabled={i === 0}
                  aria-label={`${t.up}: ${item ? tr(item.text, lang) : ''}`}
                  className="grid size-11 place-items-center rounded-full bg-lilac-100 text-plum-700 disabled:opacity-30"
                >
                  <ArrowUp className="size-5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => move(i, 1)}
                  disabled={i === value.order.length - 1}
                  aria-label={`${t.down}: ${item ? tr(item.text, lang) : ''}`}
                  className="grid size-11 place-items-center rounded-full bg-lilac-100 text-plum-700 disabled:opacity-30"
                >
                  <ArrowDown className="size-5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      </fieldset>
    );
  }
  if (value.kind === 'SHORT') {
    return (
      <label className="block">
        <span className="mb-2 block text-ink-soft">{t.typeAnswer}</span>
        <Input
          value={value.text}
          maxLength={200}
          disabled={disabled}
          onChange={(e) => onChange({ kind: 'SHORT', text: e.target.value })}
          className="text-lg"
        />
      </label>
    );
  }
  return null;
}

/**
 * The quiz in the kids space. Answers stay in the browser until "send"; the service grades them
 * and returns which were right, with the right answers, so every attempt teaches something.
 */
export function QuizPlayer({
  quiz,
  t,
  lang,
  next,
}: {
  quiz: LearnerQuiz;
  t: T;
  lang: Locale;
  /** the next lesson, offered once the quiz is passed */
  next: { href: string; label: string } | null;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<QuizActionState, FormData>(submitQuizAction, {
    status: 'idle',
  });
  const [answers, setAnswers] = useState<Record<string, Answer>>(() =>
    Object.fromEntries(quiz.questions.map((q) => [q.id, blank(q)])),
  );
  // the result shown is the latest graded attempt, until the child chooses to try again
  const [dismissed, setDismissed] = useState(0);
  const result: AttemptResult | null =
    state.status === 'graded' && state.result.number !== dismissed ? state.result : null;

  // after grading, refresh the page data (attempts used, lesson status); no state is set here
  useEffect(() => {
    if (state.status === 'graded') router.refresh();
  }, [state, router]);

  const used = Math.max(quiz.attemptsUsed, state.status === 'graded' ? state.result.number : 0);
  const left = quiz.maxAttempts === null ? Infinity : quiz.maxAttempts - used;
  const byQuestion = new Map(result?.results.map((r) => [r.questionId, r]));

  const retry = () => {
    if (state.status === 'graded') setDismissed(state.result.number);
    setAnswers(Object.fromEntries(quiz.questions.map((q) => [q.id, blank(q)])));
  };

  return (
    <div className="space-y-6">
      <Card tone="play" padding="lg" className="space-y-2">
        <p className="text-lg">{t.intro.replace('{pass}', String(quiz.passPercent))}</p>
        <p className="text-ink-soft">
          {quiz.maxAttempts === null
            ? t.attemptsUnlimited
            : t.attempts.replace('{used}', String(used)).replace('{max}', String(quiz.maxAttempts))}
          {quiz.bestPercent !== null
            ? ` · ${t.best.replace('{percent}', String(quiz.bestPercent))}`
            : ''}
        </p>
      </Card>

      {result ? (
        <div
          role="status"
          className={cn(
            'rounded-[2rem] p-6 text-center',
            result.passed ? 'bg-success-bg text-success' : 'bg-sun-300/40 text-plum-900',
          )}
        >
          <p className="font-play text-3xl font-bold">
            {(result.passed ? t.passed : t.failed).replace('{percent}', String(result.percent))}
          </p>
          <Progress
            value={result.percent}
            label={String(result.percent)}
            variant="play"
            className="mx-auto mt-4 max-w-md"
          />
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            {result.passed && next ? (
              <Link href={next.href} className={buttonVariants({ size: 'lg' })}>
                {next.label}
              </Link>
            ) : null}
            {left > 0 ? (
              <Button
                type="button"
                size="lg"
                intent={result.passed ? 'outline' : 'primary'}
                onClick={retry}
              >
                {t.tryAgain}
              </Button>
            ) : (
              <p className="text-lg">{t.noAttempts}</p>
            )}
          </div>
        </div>
      ) : null}

      {state.status === 'error' ? (
        <p role="alert" className="rounded-2xl bg-danger-bg p-4 text-danger">
          {state.code === 'NO_ATTEMPTS' ? t.noAttempts : t.wrong}
        </p>
      ) : null}

      <form action={action} className="space-y-5">
        <input type="hidden" name="lessonId" value={quiz.lessonId} />
        <input type="hidden" name="answers" value={JSON.stringify(answers)} />
        <ol className="space-y-5">
          {quiz.questions.map((q, i) => {
            const r = byQuestion.get(q.id);
            return (
              <li key={q.id}>
                <Card
                  padding="lg"
                  className={cn(
                    'space-y-4',
                    r && (r.correct ? 'ring-2 ring-success' : 'ring-2 ring-sun-400'),
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted">
                    <span>
                      {t.question
                        .replace('{n}', String(i + 1))
                        .replace('{total}', String(quiz.questions.length))}
                    </span>
                    <span>{t.points.replace('{n}', String(q.points))}</span>
                  </div>
                  <h2 className="font-play text-2xl font-bold">{tr(q.prompt, lang)}</h2>
                  {q.imageFileId ? (
                    <img
                      src={`/api/learn/quiz-images/${quiz.lessonId}/${q.imageFileId}`}
                      alt=""
                      className="max-h-72 rounded-2xl object-contain"
                    />
                  ) : null}
                  <QuestionInput
                    q={q}
                    value={answers[q.id] ?? blank(q)}
                    onChange={(a) => setAnswers((s) => ({ ...s, [q.id]: a }))}
                    t={t}
                    lang={lang}
                    disabled={Boolean(result) || pending}
                  />
                  {r ? (
                    <p
                      className={cn(
                        'flex items-start gap-2 text-lg font-semibold',
                        r.correct ? 'text-success' : 'text-plum-900',
                      )}
                    >
                      {r.correct ? (
                        <CheckCircle2 aria-hidden="true" className="mt-1 size-5 shrink-0" />
                      ) : (
                        <XCircle aria-hidden="true" className="mt-1 size-5 shrink-0" />
                      )}
                      <span>
                        {r.correct ? t.right : t.wrong}
                        {r.correct ? null : (
                          <span className="block font-normal">
                            {t.expected.replace('{answer}', describe(q, r.expected, lang))}
                          </span>
                        )}
                      </span>
                    </p>
                  ) : null}
                </Card>
              </li>
            );
          })}
        </ol>
        {result ? null : left > 0 ? (
          <Button type="submit" size="lg" disabled={pending} className="w-full sm:w-auto">
            {pending ? t.sending : t.submit}
          </Button>
        ) : (
          <p className="text-lg text-ink-soft">{t.noAttempts}</p>
        )}
      </form>
    </div>
  );
}
