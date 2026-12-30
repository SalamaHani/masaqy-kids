'use client';

import { useActionState, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import {
  QUESTION_KINDS,
  type LessonFileInfo,
  type Localized,
  type QuestionKind,
} from '@masaqy/contracts';
import { Button, Checkbox, Field, Input, Select, Textarea } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import type { AdminState } from './actions';
import { LocalizedInput, Status, Submit } from './admin-forms';
import { saveQuizAction } from './lesson-actions';

type T = Dictionary['admin'];
const empty = (): Localized => ({ ar: '', en: '' });

/** The authoring shape (correct answers by position), as the service returns and expects it. */
type Choice = { text: Localized };
export type QuizQuestionInput =
  | {
      kind: 'SINGLE';
      prompt: Localized;
      imageFileId: string | null;
      points: number;
      options: Choice[];
      correct: number;
    }
  | {
      kind: 'MULTIPLE';
      prompt: Localized;
      imageFileId: string | null;
      points: number;
      options: Choice[];
      correct: number[];
    }
  | {
      kind: 'MATCHING';
      prompt: Localized;
      imageFileId: string | null;
      points: number;
      pairs: { left: Localized; right: Localized }[];
    }
  | {
      kind: 'ORDERING';
      prompt: Localized;
      imageFileId: string | null;
      points: number;
      items: Choice[];
    }
  | {
      kind: 'SHORT';
      prompt: Localized;
      imageFileId: string | null;
      points: number;
      accepted: string[];
    };

export interface QuizInput {
  passPercent: number;
  maxAttempts: number | null;
  attempts: number;
  questions: QuizQuestionInput[];
}

function fresh(
  kind: QuestionKind,
  prompt: Localized = empty(),
  imageFileId: string | null = null,
  points = 1,
): QuizQuestionInput {
  const base = { prompt, imageFileId, points };
  switch (kind) {
    case 'SINGLE':
      return { ...base, kind, options: [{ text: empty() }, { text: empty() }], correct: 0 };
    case 'MULTIPLE':
      return { ...base, kind, options: [{ text: empty() }, { text: empty() }], correct: [0] };
    case 'MATCHING':
      return {
        ...base,
        kind,
        pairs: [
          { left: empty(), right: empty() },
          { left: empty(), right: empty() },
        ],
      };
    case 'ORDERING':
      return { ...base, kind, items: [{ text: empty() }, { text: empty() }] };
    case 'SHORT':
      return { ...base, kind, accepted: [''] };
  }
}

function ListControls({
  onAdd,
  addLabel,
  canAdd,
}: {
  onAdd: () => void;
  addLabel: string;
  canAdd: boolean;
}) {
  return (
    <Button
      type="button"
      size="sm"
      intent="soft"
      disabled={!canAdd}
      onClick={onAdd}
      className="gap-1"
    >
      <Plus aria-hidden="true" className="size-4" />
      {addLabel}
    </Button>
  );
}

function QuestionEditor({
  q,
  onChange,
  t,
  images,
}: {
  q: QuizQuestionInput;
  onChange: (q: QuizQuestionInput) => void;
  t: T;
  images: LessonFileInfo[];
}) {
  const k = t.quiz;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={k.kind}>
          {(p) => (
            <Select
              {...p}
              value={q.kind}
              onChange={(e) =>
                onChange(fresh(e.target.value as QuestionKind, q.prompt, q.imageFileId, q.points))
              }
            >
              {QUESTION_KINDS.map((x) => (
                <option key={x} value={x}>
                  {k.kinds[x]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={k.points}>
          {(p) => (
            <Input
              {...p}
              type="number"
              min={1}
              max={10}
              value={q.points}
              onChange={(e) =>
                onChange({ ...q, points: Math.min(10, Math.max(1, Number(e.target.value) || 1)) })
              }
            />
          )}
        </Field>
        <Field label={k.image}>
          {(p) => (
            <Select
              {...p}
              value={q.imageFileId ?? ''}
              onChange={(e) => onChange({ ...q, imageFileId: e.target.value || null })}
            >
              <option value="">{k.noImage}</option>
              {images.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <LocalizedInput
        t={t}
        label={k.prompt}
        value={q.prompt}
        onChange={(prompt) => onChange({ ...q, prompt })}
      />

      {q.kind === 'SINGLE' || q.kind === 'MULTIPLE' ? (
        <fieldset className="space-y-3 rounded-xl border border-line p-3">
          {q.options.map((o, i) => {
            const isCorrect = q.kind === 'SINGLE' ? q.correct === i : q.correct.includes(i);
            const setCorrect = (on: boolean) =>
              q.kind === 'SINGLE'
                ? onChange({ ...q, correct: i })
                : onChange({
                    ...q,
                    correct: on ? [...q.correct, i] : q.correct.filter((c) => c !== i),
                  });
            const removeAt = () => {
              const options = q.options.filter((_, j) => j !== i);
              if (q.kind === 'SINGLE')
                onChange({
                  ...q,
                  options,
                  correct: q.correct === i ? 0 : q.correct > i ? q.correct - 1 : q.correct,
                });
              else
                onChange({
                  ...q,
                  options,
                  correct: q.correct.filter((c) => c !== i).map((c) => (c > i ? c - 1 : c)),
                });
            };
            return (
              <div key={i} className="grid items-end gap-3 md:grid-cols-[1fr_auto_auto]">
                <LocalizedInput
                  t={t}
                  label={k.option.replace('{n}', String(i + 1))}
                  value={o.text}
                  onChange={(text) =>
                    onChange({
                      ...q,
                      options: q.options.map((x, j) => (j === i ? { text } : x)),
                    } as QuizQuestionInput)
                  }
                />
                <Checkbox
                  label={k.correct}
                  checked={isCorrect}
                  onChange={(e) => setCorrect(e.target.checked)}
                />
                <Button
                  type="button"
                  size="sm"
                  intent="ghost"
                  disabled={q.options.length <= 2}
                  onClick={removeAt}
                  aria-label={k.remove}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              </div>
            );
          })}
          <ListControls
            addLabel={k.addOption}
            canAdd={q.options.length < 6}
            onAdd={() =>
              onChange({ ...q, options: [...q.options, { text: empty() }] } as QuizQuestionInput)
            }
          />
        </fieldset>
      ) : null}

      {q.kind === 'MATCHING' ? (
        <fieldset className="space-y-3 rounded-xl border border-line p-3">
          {q.pairs.map((pair, i) => (
            <div key={i} className="space-y-2 rounded-xl bg-paper p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">
                  {k.pair.replace('{n}', String(i + 1))}
                </span>
                <Button
                  type="button"
                  size="sm"
                  intent="ghost"
                  disabled={q.pairs.length <= 2}
                  onClick={() => onChange({ ...q, pairs: q.pairs.filter((_, j) => j !== i) })}
                  aria-label={k.remove}
                >
                  <Trash2 aria-hidden="true" className="size-4" />
                </Button>
              </div>
              <LocalizedInput
                t={t}
                label={k.left}
                value={pair.left}
                onChange={(left) =>
                  onChange({ ...q, pairs: q.pairs.map((x, j) => (j === i ? { ...x, left } : x)) })
                }
              />
              <LocalizedInput
                t={t}
                label={k.right}
                value={pair.right}
                onChange={(right) =>
                  onChange({ ...q, pairs: q.pairs.map((x, j) => (j === i ? { ...x, right } : x)) })
                }
              />
            </div>
          ))}
          <ListControls
            addLabel={k.addPair}
            canAdd={q.pairs.length < 6}
            onAdd={() => onChange({ ...q, pairs: [...q.pairs, { left: empty(), right: empty() }] })}
          />
        </fieldset>
      ) : null}

      {q.kind === 'ORDERING' ? (
        <fieldset className="space-y-3 rounded-xl border border-line p-3">
          {q.items.map((item, i) => (
            <div key={i} className="grid items-end gap-3 md:grid-cols-[1fr_auto]">
              <LocalizedInput
                t={t}
                label={k.item.replace('{n}', String(i + 1))}
                value={item.text}
                onChange={(text) =>
                  onChange({ ...q, items: q.items.map((x, j) => (j === i ? { text } : x)) })
                }
              />
              <Button
                type="button"
                size="sm"
                intent="ghost"
                disabled={q.items.length <= 2}
                onClick={() => onChange({ ...q, items: q.items.filter((_, j) => j !== i) })}
                aria-label={k.remove}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </Button>
            </div>
          ))}
          <ListControls
            addLabel={k.addItem}
            canAdd={q.items.length < 6}
            onAdd={() => onChange({ ...q, items: [...q.items, { text: empty() }] })}
          />
        </fieldset>
      ) : null}

      {q.kind === 'SHORT' ? (
        <Field label={k.accepted} hint={k.acceptedHint}>
          {(p) => (
            <Textarea
              {...p}
              rows={3}
              value={q.accepted.join('\n')}
              onChange={(e) => onChange({ ...q, accepted: e.target.value.split('\n') })}
            />
          )}
        </Field>
      ) : null}
    </div>
  );
}

/** The questions of a quiz lesson, edited together and saved as a whole. */
export function QuizEditor({
  t,
  lang,
  lessonId,
  initial,
  images,
}: {
  t: T;
  lang: Locale;
  lessonId: string;
  initial: QuizInput;
  images: LessonFileInfo[];
}) {
  const [state, action] = useActionState(saveQuizAction, { status: 'idle' } as AdminState);
  const k = t.quiz;
  const [passPercent, setPass] = useState(initial.passPercent);
  const [maxAttempts, setMax] = useState(
    initial.maxAttempts === null ? '' : String(initial.maxAttempts),
  );
  const [questions, setQuestions] = useState<QuizQuestionInput[]>(initial.questions);

  const payload = {
    passPercent,
    maxAttempts: maxAttempts === '' ? null : Number(maxAttempts),
    questions: questions.map((q) =>
      q.kind === 'SHORT' ? { ...q, accepted: q.accepted.map((a) => a.trim()).filter(Boolean) } : q,
    ),
  };
  const move = (i: number, step: number) => {
    const j = i + step;
    if (j < 0 || j >= questions.length) return;
    const next = [...questions];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setQuestions(next);
  };

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="lessonId" value={lessonId} />
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={k.passPercent}>
          {(p) => (
            <Input
              {...p}
              type="number"
              min={0}
              max={100}
              value={passPercent}
              onChange={(e) => setPass(Math.min(100, Math.max(0, Number(e.target.value) || 0)))}
            />
          )}
        </Field>
        <Field label={k.maxAttempts}>
          {(p) => (
            <Input
              {...p}
              type="number"
              min={1}
              max={20}
              value={maxAttempts}
              onChange={(e) => setMax(e.target.value)}
            />
          )}
        </Field>
        <p className="self-end pb-3 text-sm text-ink-muted">
          {k.attemptsSoFar.replace('{n}', String(initial.attempts))}
        </p>
      </div>

      <ol className="space-y-4">
        {questions.map((q, i) => (
          <li key={i} className="space-y-3 rounded-card border border-line bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-play text-lg font-bold text-plum-700">
                {i + 1}. {k.kinds[q.kind]}
              </span>
              <span className="flex gap-1">
                <Button
                  type="button"
                  size="sm"
                  intent="ghost"
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                  aria-label={t.lessons.up}
                >
                  <ArrowUp aria-hidden="true" className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  intent="ghost"
                  disabled={i === questions.length - 1}
                  onClick={() => move(i, 1)}
                  aria-label={t.lessons.down}
                >
                  <ArrowDown aria-hidden="true" className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="sm"
                  intent="ghost"
                  onClick={() => setQuestions(questions.filter((_, j) => j !== i))}
                >
                  {k.removeQuestion}
                </Button>
              </span>
            </div>
            <QuestionEditor
              q={q}
              t={t}
              images={images}
              onChange={(nq) => setQuestions(questions.map((x, j) => (j === i ? nq : x)))}
            />
          </li>
        ))}
      </ol>
      <Button
        type="button"
        intent="soft"
        disabled={questions.length >= 50}
        onClick={() => setQuestions([...questions, fresh('SINGLE')])}
        className="gap-1"
      >
        <Plus aria-hidden="true" className="size-4" />
        {k.addQuestion}
      </Button>
      <Status state={state} />
      <Submit label={k.save} />
    </form>
  );
}
