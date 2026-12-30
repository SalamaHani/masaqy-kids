'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Download,
  Loader2,
  Paintbrush,
  Pencil,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from 'lucide-react';
import { BOOK_PAGE_PROMPT_MAX, type BookPageView, type BookView } from '@masaqy/contracts';
import { Badge, Button, buttonVariants, cn } from '@masaqy/ui';
import type { BooksT } from './book-maker';

const busy = (p: BookPageView) => p.status === 'PENDING' || p.status === 'DRAWING';

function PageCard({
  t,
  book,
  page,
  colorHref,
  canRedraw,
  onRedraw,
}: {
  t: BooksT;
  book: BookView;
  page: BookPageView;
  colorHref: string;
  canRedraw: boolean;
  onRedraw: (n: number, prompt?: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [prompt, setPrompt] = useState(page.prompt);
  const [sending, setSending] = useState(false);
  const label = page.n === 1 ? t.cover : t.pageN.replace('{n}', String(page.n));
  const src = `/api/play/books/${book.id}/pages/${page.n}/image?v=${page.version}${page.hasColored ? '&colored=1' : ''}`;

  async function redraw(withPrompt: boolean) {
    setSending(true);
    const ok = await onRedraw(page.n, withPrompt ? prompt.trim() : undefined);
    setSending(false);
    if (ok) setEditing(false);
  }

  return (
    <li className="flex flex-col overflow-hidden rounded-3xl bg-white ring-1 ring-line">
      <div className="relative grid aspect-[2/3] place-items-center bg-white">
        {page.version > 0 ? (
          <img
            src={src}
            alt={`${label}: ${page.prompt}`}
            className={cn('size-full object-contain', busy(page) && 'opacity-40')}
          />
        ) : null}
        {busy(page) ? (
          <div className="absolute inset-0 grid place-items-center">
            <span className="flex flex-col items-center gap-2 font-semibold text-plum-700">
              <Loader2 aria-hidden="true" className="size-10 animate-spin" />
              {t.pageStatus[page.status]}
            </span>
          </div>
        ) : page.status === 'FAILED' ? (
          <div className="absolute inset-0 grid place-items-center p-4 text-center">
            <span className="flex flex-col items-center gap-2 text-danger">
              <TriangleAlert aria-hidden="true" className="size-8" />
              <span className="font-semibold">{t.pageStatus.FAILED}</span>
              {page.error ? <span className="text-sm">{page.error}</span> : null}
            </span>
          </div>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-3 border-t border-line p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-play text-lg font-bold text-plum-700">{label}</h3>
          {page.hasColored ? <Badge tone="success">{t.colored}</Badge> : null}
        </div>
        {editing ? (
          <div className="space-y-2">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              maxLength={BOOK_PAGE_PROMPT_MAX}
              rows={3}
              aria-label={t.edit}
              className="w-full rounded-xl border-2 border-line-strong p-2 focus:border-plum-500 focus:outline-none"
            />
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={sending || !prompt.trim() || !canRedraw}
                onClick={() => redraw(true)}
              >
                <RefreshCw aria-hidden="true" />
                {sending ? t.redrawing : t.redraw}
              </Button>
              <Button
                size="sm"
                intent="ghost"
                onClick={() => {
                  setPrompt(page.prompt);
                  setEditing(false);
                }}
              >
                {t.cancel}
              </Button>
            </div>
          </div>
        ) : (
          <p className="flex-1 text-sm text-ink-soft">{page.prompt}</p>
        )}
        {!editing && !busy(page) ? (
          <div className="flex flex-wrap gap-2">
            {page.status === 'READY' ? (
              <Link href={colorHref} className={buttonVariants({ size: 'sm', intent: 'action' })}>
                <Paintbrush aria-hidden="true" />
                {t.color}
              </Link>
            ) : null}
            <Button size="sm" intent="soft" disabled={!canRedraw} onClick={() => setEditing(true)}>
              <Pencil aria-hidden="true" />
              {t.edit}
            </Button>
            <Button
              size="sm"
              intent="outline"
              disabled={sending || !canRedraw}
              onClick={() => redraw(false)}
            >
              <RefreshCw aria-hidden="true" />
              {t.redraw}
            </Button>
            {page.status === 'READY' ? (
              <a
                href={`${src}&download=1`}
                download
                className={buttonVariants({ size: 'sm', intent: 'ghost' })}
                aria-label={`${t.downloadPage}: ${label}`}
              >
                <Download aria-hidden="true" />
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

/** One book: its pages as they are drawn, each one to rewrite, redraw or colour; PDF downloads. */
export function BookViewer({
  t,
  initial,
  redrawsLeft: initialRedraws,
  colorHref,
  booksHref,
}: {
  t: BooksT;
  initial: BookView;
  redrawsLeft: number;
  /** the colouring page for a page, with {n} */
  colorHref: string;
  booksHref: string;
}) {
  const router = useRouter();
  const [book, setBook] = useState(initial);
  const [redrawsLeft, setRedrawsLeft] = useState(initialRedraws);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const drawing = book.pages.some(busy);

  // while pages are being drawn, look again every few seconds
  useEffect(() => {
    if (!drawing) return;
    const timer = setInterval(async () => {
      const res = await fetch(`/api/play/books/${book.id}`, { cache: 'no-store' }).catch(
        () => null,
      );
      if (res?.ok) setBook((await res.json()) as BookView);
    }, 4000);
    return () => clearInterval(timer);
  }, [drawing, book.id]);

  async function redraw(n: number, prompt?: string): Promise<boolean> {
    setError(null);
    const res = await fetch(`/api/play/books/${book.id}/pages/${n}/redraw`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(prompt ? { prompt } : {}),
    }).catch(() => null);
    if (res?.ok) {
      setBook((await res.json()) as BookView);
      setRedrawsLeft((r) => Math.max(0, r - 1));
      return true;
    }
    setError(res?.status === 429 ? t.redrawsLeft.replace('{n}', '0') : t.error);
    return false;
  }

  async function remove() {
    const res = await fetch(`/api/play/books/${book.id}`, { method: 'DELETE' }).catch(() => null);
    if (res?.ok) {
      router.push(booksHref);
      router.refresh();
    } else setError(t.error);
  }

  const ready = book.pages.some((p) => p.status === 'READY');
  const anyColored = book.pages.some((p) => p.hasColored);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-play text-4xl font-bold text-plum-700">{book.title}</h1>
          <p className="max-w-[65ch] text-lg text-ink-soft">{book.idea}</p>
          <Badge
            tone={
              book.status === 'READY' ? 'success' : book.status === 'DRAWING' ? 'blue' : 'warning'
            }
          >
            {t.status[book.status]}
          </Badge>
        </div>
        <div className="flex flex-wrap gap-2">
          {ready ? (
            <a
              href={`/api/play/books/${book.id}/pdf`}
              download
              className={buttonVariants({ intent: 'primary' })}
            >
              <Download aria-hidden="true" />
              {t.downloadPdf}
            </a>
          ) : null}
          {anyColored ? (
            <a
              href={`/api/play/books/${book.id}/pdf?colored=1`}
              download
              className={buttonVariants({ intent: 'soft' })}
            >
              <Download aria-hidden="true" />
              {t.downloadColored}
            </a>
          ) : null}
        </div>
      </div>

      {drawing ? (
        <p
          role="status"
          className="flex items-center gap-3 rounded-3xl bg-blue-100/60 p-4 font-semibold text-blue-700"
        >
          <Loader2 aria-hidden="true" className="size-5 shrink-0 animate-spin" />
          {t.drawingNote}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded-2xl bg-danger-bg px-4 py-3 text-danger">
          {error}
        </p>
      ) : null}
      <p className="text-sm text-ink-muted">{t.redrawsLeft.replace('{n}', String(redrawsLeft))}</p>

      <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {book.pages.map((p) => (
          <PageCard
            key={`${p.n}-${p.version}-${p.status}`}
            t={t}
            book={book}
            page={p}
            colorHref={colorHref.replace('{n}', String(p.n))}
            canRedraw={redrawsLeft > 0}
            onRedraw={redraw}
          />
        ))}
      </ol>

      <div className="border-t border-line pt-6">
        {confirmDelete ? (
          <div
            role="alertdialog"
            aria-label={t.deleteConfirm}
            className="flex flex-wrap items-center gap-3"
          >
            <span className="font-semibold">{t.deleteConfirm}</span>
            <Button intent="danger" onClick={remove}>
              {t.deleteYes}
            </Button>
            <Button intent="ghost" onClick={() => setConfirmDelete(false)}>
              {t.cancel}
            </Button>
          </div>
        ) : (
          <Button intent="ghost" onClick={() => setConfirmDelete(true)}>
            <Trash2 aria-hidden="true" />
            {t.delete}
          </Button>
        )}
      </div>
    </div>
  );
}
