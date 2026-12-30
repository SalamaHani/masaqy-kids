'use client';

import { useActionState, useState } from 'react';
import {
  SCENE_ACTORS,
  SCENE_BACKDROPS,
  STORY_MAX_PAGES,
  STORY_MAX_QUESTIONS,
  STORY_TEXT_MAX,
  type AdminStory,
  type StoryContent,
  type StoryPage,
  type StoryQuestion,
} from '@masaqy/contracts';
import { Button, Checkbox, Field, Input, Select } from '@masaqy/ui';
import { SceneView } from '@/components/activities/scene';
import type { Dictionary, Locale } from '@/lib/i18n';
import { Status, Submit } from '../admin-forms';
import type { AdminState } from '../actions';
import { deleteStoryAction, saveStoryAction, toggleStoryAction } from './actions';

type T = Dictionary['admin'];
const idle: AdminState = { status: 'idle' };

export function StoryToggle({
  lang,
  id,
  field,
  value,
  label,
}: {
  lang: Locale;
  id: string;
  field: 'published' | 'isFree';
  value: boolean;
  label: string;
}) {
  const [state, action] = useActionState(toggleStoryAction, idle);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name={field} value={String(value)} />
      <Submit label={label} />
      {state.status === 'error' ? <Status state={state} /> : null}
    </form>
  );
}

export function StoryDeleteForm({ t, lang, id }: { t: T; lang: Locale; id: string }) {
  const [state, action] = useActionState(deleteStoryAction, idle);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={id} />
      <Submit label={t.common.delete} intent="danger" />
      <Status state={state} />
    </form>
  );
}

// ---------- the editor ----------

interface Draft {
  slug: string;
  titleAr: string;
  titleEn: string;
  summaryAr: string;
  summaryEn: string;
  ageMin: number;
  ageMax: number;
  isFree: boolean;
  content: StoryContent;
}

const newPage = (n: number): StoryPage => ({
  id: `p${n}`,
  text: { ar: '', en: '' },
  scene: { bg: 'meadow', actors: [{ a: 'kid', x: 50, y: 62, s: 30 }] },
});
const newQuestion = (): StoryQuestion => ({
  q: { ar: '', en: '' },
  options: [
    { ar: '', en: '' },
    { ar: '', en: '' },
  ],
  answer: 0,
});

function nextId(pages: StoryPage[]): string {
  let n = pages.length + 1;
  while (pages.some((p) => p.id === `p${n}`)) n++;
  return `p${n}`;
}

const small =
  'rounded-lg px-2 py-1 text-sm font-semibold ring-1 ring-line hover:bg-plum-50 disabled:opacity-40';

/**
 * Writing a story as forms, not JSON: pages with a picture (backdrop and characters), text in
 * both languages, choices that lead to other pages, then questions. The service checks it all.
 */
export function StoryEditor({ t, lang, story }: { t: T; lang: Locale; story?: AdminStory }) {
  const s = t.stories;
  const [state, action] = useActionState(saveStoryAction, idle);
  const [d, setD] = useState<Draft>(() =>
    story
      ? {
          slug: story.slug,
          titleAr: story.title.ar,
          titleEn: story.title.en,
          summaryAr: story.summary.ar,
          summaryEn: story.summary.en,
          ageMin: story.ageMin,
          ageMax: story.ageMax,
          isFree: story.isFree,
          content: story.content,
        }
      : {
          slug: '',
          titleAr: '',
          titleEn: '',
          summaryAr: '',
          summaryEn: '',
          ageMin: 4,
          ageMax: 8,
          isFree: true,
          content: { v: 1, pages: [newPage(1)], questions: [] },
        },
  );
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const pages = d.content.pages;
  const questions = d.content.questions;
  const setPages = (fn: (p: StoryPage[]) => StoryPage[]) =>
    setD((x) => ({ ...x, content: { ...x.content, pages: fn(structuredClone(x.content.pages)) } }));
  const setQuestions = (fn: (q: StoryQuestion[]) => StoryQuestion[]) =>
    setD((x) => ({
      ...x,
      content: { ...x.content, questions: fn(structuredClone(x.content.questions)) },
    }));
  const page = (i: number, fn: (p: StoryPage) => void) =>
    setPages((ps) => {
      fn(ps[i]!);
      return ps;
    });
  const question = (i: number, fn: (q: StoryQuestion) => void) =>
    setQuestions((qs) => {
      fn(qs[i]!);
      return qs;
    });
  const move = <X,>(xs: X[], i: number, by: number) => {
    const j = i + by;
    if (j < 0 || j >= xs.length) return xs;
    [xs[i], xs[j]] = [xs[j]!, xs[i]!];
    return xs;
  };
  const num = (v: string, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number(v) || 0));

  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="lang" value={lang} />
      {story ? <input type="hidden" name="id" value={story.id} /> : null}
      <input type="hidden" name="story" value={JSON.stringify(d)} />

      <section className="space-y-3 rounded-card border border-line bg-white p-5">
        <Field label={s.slug} required>
          {(p) => (
            <Input
              {...p}
              dir="ltr"
              value={d.slug}
              pattern="[a-z0-9-]{2,60}"
              maxLength={60}
              onChange={(e) => set('slug', e.target.value.toLowerCase())}
            />
          )}
        </Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={s.titleAr} required>
            {(p) => (
              <Input
                {...p}
                dir="rtl"
                maxLength={80}
                value={d.titleAr}
                onChange={(e) => set('titleAr', e.target.value)}
              />
            )}
          </Field>
          <Field label={s.titleEn} required>
            {(p) => (
              <Input
                {...p}
                dir="ltr"
                maxLength={80}
                value={d.titleEn}
                onChange={(e) => set('titleEn', e.target.value)}
              />
            )}
          </Field>
          <Field label={s.summaryAr} required>
            {(p) => (
              <Input
                {...p}
                dir="rtl"
                maxLength={300}
                value={d.summaryAr}
                onChange={(e) => set('summaryAr', e.target.value)}
              />
            )}
          </Field>
          <Field label={s.summaryEn} required>
            {(p) => (
              <Input
                {...p}
                dir="ltr"
                maxLength={300}
                value={d.summaryEn}
                onChange={(e) => set('summaryEn', e.target.value)}
              />
            )}
          </Field>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <Field label={s.ageMin} required>
            {(p) => (
              <Input
                {...p}
                type="number"
                min={3}
                max={16}
                value={d.ageMin}
                onChange={(e) => set('ageMin', num(e.target.value, 3, 16))}
              />
            )}
          </Field>
          <Field label={s.ageMax} required>
            {(p) => (
              <Input
                {...p}
                type="number"
                min={3}
                max={16}
                value={d.ageMax}
                onChange={(e) => set('ageMax', num(e.target.value, 3, 16))}
              />
            )}
          </Field>
          <div className="pt-7">
            <Checkbox
              label={s.isFree}
              checked={d.isFree}
              onChange={(e) => set('isFree', e.target.checked)}
            />
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold">{s.pages}</h2>
          <p className="text-sm text-ink-muted">{s.flowHint}</p>
        </div>
        {pages.map((pg, i) => (
          <fieldset key={i} className="space-y-3 rounded-card border border-line bg-white p-5">
            <legend className="px-1 font-bold">{s.page.replace('{n}', String(i + 1))}</legend>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={small}
                disabled={i === 0}
                onClick={() => setPages((ps) => move(ps, i, -1))}
              >
                {s.up}
              </button>
              <button
                type="button"
                className={small}
                disabled={i === pages.length - 1}
                onClick={() => setPages((ps) => move(ps, i, 1))}
              >
                {s.down}
              </button>
              <button
                type="button"
                className={`${small} text-danger`}
                disabled={pages.length === 1}
                onClick={() => setPages((ps) => ps.filter((_, k) => k !== i))}
              >
                {s.removePage}
              </button>
            </div>
            <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
              <div className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={s.pageId} required>
                    {(p) => (
                      <Input
                        {...p}
                        dir="ltr"
                        value={pg.id}
                        pattern="[a-z0-9-]{1,20}"
                        maxLength={20}
                        onChange={(e) => page(i, (x) => void (x.id = e.target.value.toLowerCase()))}
                      />
                    )}
                  </Field>
                  <Field label={s.backdrop}>
                    {(p) => (
                      <Select
                        {...p}
                        value={pg.scene.bg}
                        onChange={(e) =>
                          page(
                            i,
                            (x) => void (x.scene.bg = e.target.value as StoryPage['scene']['bg']),
                          )
                        }
                      >
                        {SCENE_BACKDROPS.map((b) => (
                          <option key={b} value={b}>
                            {s.backdrops[b]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                </div>
                <Field label={s.textAr} required>
                  {(p) => (
                    <textarea
                      {...p}
                      dir="rtl"
                      rows={3}
                      maxLength={STORY_TEXT_MAX}
                      value={pg.text.ar}
                      onChange={(e) => page(i, (x) => void (x.text.ar = e.target.value))}
                      className="w-full rounded-xl border border-line p-3"
                    />
                  )}
                </Field>
                <Field label={s.textEn} required>
                  {(p) => (
                    <textarea
                      {...p}
                      dir="ltr"
                      rows={3}
                      maxLength={STORY_TEXT_MAX}
                      value={pg.text.en}
                      onChange={(e) => page(i, (x) => void (x.text.en = e.target.value))}
                      className="w-full rounded-xl border border-line p-3"
                    />
                  )}
                </Field>
              </div>
              <div className="space-y-2">
                <p className="text-sm font-semibold text-ink-muted">{s.preview}</p>
                <SceneView scene={pg.scene} className="w-full rounded-xl ring-1 ring-line" />
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold">{s.actors}</h3>
              {pg.scene.actors.map((a, k) => (
                <div key={k} className="flex flex-wrap items-end gap-2">
                  <label className="text-sm">
                    <span className="block text-ink-muted">{s.actor}</span>
                    <select
                      value={a.a}
                      onChange={(e) =>
                        page(
                          i,
                          (x) =>
                            void (x.scene.actors[k]!.a = e.target
                              .value as (typeof SCENE_ACTORS)[number]),
                        )
                      }
                      className="h-10 rounded-lg border border-line px-2"
                    >
                      {SCENE_ACTORS.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(['x', 'y', 's'] as const).map((f) => (
                    <label key={f} className="text-sm">
                      <span className="block text-ink-muted">
                        {f === 'x' ? s.x : f === 'y' ? s.y : s.size}
                      </span>
                      <input
                        type="number"
                        value={a[f]}
                        min={f === 's' ? 5 : 0}
                        max={f === 's' ? 80 : 100}
                        onChange={(e) =>
                          page(
                            i,
                            (x) =>
                              void (x.scene.actors[k]![f] = num(
                                e.target.value,
                                f === 's' ? 5 : 0,
                                f === 's' ? 80 : 100,
                              )),
                          )
                        }
                        className="h-10 w-20 rounded-lg border border-line px-2"
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    className={`${small} text-danger`}
                    onClick={() => page(i, (x) => void x.scene.actors.splice(k, 1))}
                  >
                    {s.remove}
                  </button>
                </div>
              ))}
              <button
                type="button"
                className={small}
                disabled={pg.scene.actors.length >= 6}
                onClick={() =>
                  page(i, (x) => void x.scene.actors.push({ a: 'star', x: 50, y: 30, s: 20 }))
                }
              >
                + {s.addActor}
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold">{s.choices}</h3>
              {(pg.choices ?? []).map((c, k) => (
                <div key={k} className="grid gap-2 sm:grid-cols-[1fr_1fr_160px_auto] sm:items-end">
                  <Input
                    aria-label={s.labelAr}
                    placeholder={s.labelAr}
                    dir="rtl"
                    maxLength={80}
                    value={c.label.ar}
                    onChange={(e) =>
                      page(i, (x) => void (x.choices![k]!.label.ar = e.target.value))
                    }
                  />
                  <Input
                    aria-label={s.labelEn}
                    placeholder={s.labelEn}
                    dir="ltr"
                    maxLength={80}
                    value={c.label.en}
                    onChange={(e) =>
                      page(i, (x) => void (x.choices![k]!.label.en = e.target.value))
                    }
                  />
                  <Select
                    aria-label={s.to}
                    value={c.to}
                    onChange={(e) => page(i, (x) => void (x.choices![k]!.to = e.target.value))}
                  >
                    {pages.map((o, oi) => (
                      <option key={oi} value={o.id}>
                        {s.to}: {o.id}
                      </option>
                    ))}
                  </Select>
                  <button
                    type="button"
                    className={`${small} text-danger`}
                    onClick={() =>
                      page(i, (x) => void (x.choices = x.choices!.filter((_, z) => z !== k)))
                    }
                  >
                    {s.remove}
                  </button>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  className={small}
                  disabled={(pg.choices?.length ?? 0) >= 3}
                  onClick={() =>
                    page(
                      i,
                      (x) =>
                        void (x.choices = [
                          ...(x.choices ?? []),
                          {
                            label: { ar: '', en: '' },
                            to: pages[Math.min(i + 1, pages.length - 1)]!.id,
                          },
                        ]),
                    )
                  }
                >
                  + {s.addChoice}
                </button>
                <Checkbox
                  label={s.end}
                  checked={!!pg.end}
                  onChange={(e) =>
                    page(i, (x) => void (e.target.checked ? (x.end = true) : delete x.end))
                  }
                />
              </div>
            </div>
          </fieldset>
        ))}
        <Button
          type="button"
          intent="soft"
          disabled={pages.length >= STORY_MAX_PAGES}
          onClick={() => setPages((ps) => [...ps, { ...newPage(0), id: nextId(ps) }])}
        >
          + {s.addPage}
        </Button>
      </section>

      <section className="space-y-4">
        <h2 className="text-xl font-bold">{s.questions}</h2>
        {questions.map((q, i) => (
          <fieldset key={i} className="space-y-3 rounded-card border border-line bg-white p-5">
            <legend className="px-1 font-bold">{s.question.replace('{n}', String(i + 1))}</legend>
            <div className="grid gap-3 md:grid-cols-2">
              <Input
                aria-label={s.qAr}
                placeholder={s.qAr}
                dir="rtl"
                maxLength={200}
                value={q.q.ar}
                onChange={(e) => question(i, (x) => void (x.q.ar = e.target.value))}
              />
              <Input
                aria-label={s.qEn}
                placeholder={s.qEn}
                dir="ltr"
                maxLength={200}
                value={q.q.en}
                onChange={(e) => question(i, (x) => void (x.q.en = e.target.value))}
              />
            </div>
            <div role="radiogroup" aria-label={s.correct} className="space-y-2">
              {q.options.map((o, k) => (
                <div
                  key={k}
                  className="grid gap-2 sm:grid-cols-[auto_1fr_1fr_auto] sm:items-center"
                >
                  <label className="flex items-center gap-2 text-sm font-semibold">
                    <input
                      type="radio"
                      name={`answer-${i}`}
                      checked={q.answer === k}
                      onChange={() => question(i, (x) => void (x.answer = k))}
                    />
                    {s.option.replace('{n}', String(k + 1))}
                  </label>
                  <Input
                    aria-label={`${s.option.replace('{n}', String(k + 1))} AR`}
                    dir="rtl"
                    maxLength={80}
                    value={o.ar}
                    onChange={(e) => question(i, (x) => void (x.options[k]!.ar = e.target.value))}
                  />
                  <Input
                    aria-label={`${s.option.replace('{n}', String(k + 1))} EN`}
                    dir="ltr"
                    maxLength={80}
                    value={o.en}
                    onChange={(e) => question(i, (x) => void (x.options[k]!.en = e.target.value))}
                  />
                  <button
                    type="button"
                    className={`${small} text-danger`}
                    disabled={q.options.length <= 2}
                    onClick={() =>
                      question(i, (x) => {
                        x.options.splice(k, 1);
                        if (x.answer >= x.options.length) x.answer = 0;
                      })
                    }
                  >
                    {s.remove}
                  </button>
                </div>
              ))}
              <p className="text-sm text-ink-muted">
                {s.correct}: {s.option.replace('{n}', String(q.answer + 1))}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={small}
                disabled={q.options.length >= 4}
                onClick={() => question(i, (x) => void x.options.push({ ar: '', en: '' }))}
              >
                + {s.addOption}
              </button>
              <button
                type="button"
                className={`${small} text-danger`}
                onClick={() => setQuestions((qs) => qs.filter((_, k) => k !== i))}
              >
                {s.remove}
              </button>
            </div>
          </fieldset>
        ))}
        <Button
          type="button"
          intent="soft"
          disabled={questions.length >= STORY_MAX_QUESTIONS}
          onClick={() => setQuestions((qs) => [...qs, newQuestion()])}
        >
          + {s.addQuestion}
        </Button>
      </section>

      <div className="sticky bottom-0 space-y-2 border-t border-line bg-white/95 py-3 backdrop-blur">
        <Status state={state} />
        <Submit label={s.save} />
      </div>
    </form>
  );
}
