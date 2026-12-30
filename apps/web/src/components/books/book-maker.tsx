'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Lightbulb, Sparkles, UserRound } from 'lucide-react';
import {
  BOOK_IDEA_MAX,
  BOOK_PAGE_BEATS,
  BOOK_PAGE_PROMPT_MAX,
  BOOK_STYLES,
  BOOK_TITLE_MAX,
  type BookStyle,
  type BookView,
} from '@masaqy/contracts';
import { Button, cn } from '@masaqy/ui';
import { useActivitySession } from '@/components/activities/session';
import type { Dictionary, Locale } from '@/lib/i18n';

export type BooksT = Dictionary['kids']['books'];

const STYLE_SAMPLE: Record<BookStyle, string> = {
  cartoon: '◕‿◕',
  simple: '○ △ □',
  detailed: '✿❀✾',
  manga: '★彡',
};

/** The "new book" form: title, idea (with ideas to pick from), style, face, page descriptions. */
export function BookMaker({
  t,
  lang,
  hasFace,
  bookHref,
}: {
  t: BooksT;
  lang: Locale;
  hasFace: boolean;
  /** where a new book opens, with {id} */
  bookHref: string;
}) {
  const router = useRouter();
  const session = useActivitySession('coloring-book-maker');
  const [title, setTitle] = useState('');
  const [idea, setIdea] = useState('');
  const [style, setStyle] = useState<BookStyle>('cartoon');
  const [useFace, setUseFace] = useState(hasFace);
  const [editPages, setEditPages] = useState(false);
  const [pages, setPages] = useState<string[]>([...BOOK_PAGE_BEATS[lang]]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pickIdea(i: { title: string; idea: string }) {
    session.touch();
    setIdea(i.idea);
    if (!title.trim()) setTitle(i.title);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    session.touch();
    setError(null);
    setBusy(true);
    const res = await fetch('/api/play/books', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        idea: idea.trim(),
        style,
        useFace: hasFace && useFace,
        lang,
        ...(editPages ? { pages: pages.map((p) => p.trim()) } : {}),
      }),
    }).catch(() => null);
    if (res?.status === 201) {
      const book = (await res.json()) as BookView;
      router.push(bookHref.replace('{id}', book.id));
      return;
    }
    setBusy(false);
    setError(res?.status === 429 ? t.noBooksLeft : res?.status === 503 ? t.aiOff : t.error);
  }

  const ready = title.trim() && idea.trim() && (!editPages || pages.every((p) => p.trim()));

  return (
    <form onSubmit={submit} className="space-y-6 rounded-3xl bg-white p-5 ring-1 ring-line sm:p-7">
      <h2 className="flex items-center gap-2 font-play text-2xl font-bold text-plum-700">
        <Sparkles aria-hidden="true" className="size-6" />
        {t.newBook}
      </h2>

      <div className="grid gap-5 lg:grid-cols-[1fr_20rem]">
        <div className="space-y-5">
          <label className="block space-y-2">
            <span className="font-semibold">{t.bookTitle}</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={BOOK_TITLE_MAX}
              placeholder={t.bookTitlePh}
              required
              className="h-12 w-full rounded-2xl border-2 border-line-strong bg-white px-4 text-lg focus:border-plum-500 focus:outline-none"
            />
          </label>
          <label className="block space-y-2">
            <span className="font-semibold">{t.idea}</span>
            <textarea
              value={idea}
              onChange={(e) => setIdea(e.target.value)}
              maxLength={BOOK_IDEA_MAX}
              placeholder={t.ideaPh}
              rows={4}
              required
              className="w-full rounded-2xl border-2 border-line-strong bg-white p-4 text-lg focus:border-plum-500 focus:outline-none"
            />
            <span className="block text-end text-sm text-ink-muted">
              {idea.length}/{BOOK_IDEA_MAX}
            </span>
          </label>
        </div>

        {/* ideas to help you */}
        <section aria-labelledby="ideas-title" className="space-y-3 rounded-3xl bg-sun-300/30 p-4">
          <h3
            id="ideas-title"
            className="flex items-center gap-2 font-play text-xl font-bold text-sun-700"
          >
            <Lightbulb aria-hidden="true" className="size-5" />
            {t.ideasTitle}
          </h3>
          <p className="text-sm text-ink-soft">{t.ideasHint}</p>
          <ul className="flex flex-wrap gap-2">
            {t.ideas.map((i) => (
              <li key={i.title}>
                <button
                  type="button"
                  onClick={() => pickIdea(i)}
                  aria-pressed={idea === i.idea}
                  className={cn(
                    'rounded-full bg-white px-3 py-1.5 text-sm font-semibold ring-1 ring-line transition hover:ring-plum-400',
                    idea === i.idea && 'bg-plum-600 text-white ring-plum-600',
                  )}
                >
                  {i.title}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <fieldset className="space-y-3">
        <legend className="mb-2 font-semibold">{t.style}</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {BOOK_STYLES.map((s) => (
            <label
              key={s}
              className="cursor-pointer rounded-2xl border-2 border-line bg-white p-3 text-center transition has-[:checked]:border-plum-500 has-[:checked]:bg-plum-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-plum-300"
            >
              <input
                type="radio"
                name="style"
                value={s}
                checked={style === s}
                onChange={() => setStyle(s)}
                className="sr-only"
              />
              <span aria-hidden="true" className="block font-play text-2xl text-plum-700">
                {STYLE_SAMPLE[s]}
              </span>
              <span className="block font-bold">{t.styles[s].name}</span>
              <span className="block text-sm text-ink-muted">{t.styles[s].hint}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {hasFace ? (
        <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-blue-100/60 p-4">
          <input
            type="checkbox"
            checked={useFace}
            onChange={(e) => setUseFace(e.target.checked)}
            className="size-5 accent-plum-600"
          />
          <UserRound aria-hidden="true" className="size-5 text-blue-700" />
          <span className="font-semibold">{t.useFace}</span>
        </label>
      ) : (
        <p className="flex items-center gap-3 rounded-2xl bg-line/50 p-4 text-ink-soft">
          <UserRound aria-hidden="true" className="size-5 shrink-0" />
          {t.noFace}
        </p>
      )}

      <details
        open={editPages}
        onToggle={(e) => setEditPages((e.target as HTMLDetailsElement).open)}
        className="rounded-2xl ring-1 ring-line"
      >
        <summary className="cursor-pointer p-4 font-semibold">{t.editPages}</summary>
        <ol className="space-y-3 px-4 pb-4">
          {pages.map((p, i) => (
            <li key={i}>
              <label className="block space-y-1">
                <span className="text-sm font-semibold text-ink-soft">
                  {i === 0 ? t.cover : t.pageN.replace('{n}', String(i + 1))}
                </span>
                <input
                  value={p}
                  maxLength={BOOK_PAGE_PROMPT_MAX}
                  onChange={(e) =>
                    setPages((all) => all.map((x, j) => (j === i ? e.target.value : x)))
                  }
                  className="h-11 w-full rounded-xl border-2 border-line-strong bg-white px-3 focus:border-plum-500 focus:outline-none"
                />
              </label>
            </li>
          ))}
        </ol>
      </details>

      {error ? (
        <p role="alert" className="rounded-2xl bg-danger-bg px-4 py-3 text-danger">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={busy || !ready}>
        <Sparkles aria-hidden="true" />
        {busy ? t.creating : t.create}
      </Button>
    </form>
  );
}
