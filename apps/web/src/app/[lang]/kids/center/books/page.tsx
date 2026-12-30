import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { BookOpen, Loader2 } from 'lucide-react';
import type { BookHome } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { BookMaker } from '@/components/books/book-maker';
import { KidsNav } from '@/components/kids/kids-ui';
import { centerHref } from '@/lib/activities';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

/** Coloring Book Maker: a new book form and the child's books. */
export default async function Books({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const dict = await getDictionary(lang);
  const t = dict.kids.books;
  const res = await asChild<BookHome>('/play/books');
  if (!res.ok) return <p role="alert">{t.error}</p>;
  const home = res.data;

  return (
    <div className="space-y-8">
      <KidsNav t={dict.kids.nav} lang={lang} current="center" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="max-w-[60ch] space-y-1">
          <h1 className="font-play text-4xl font-bold text-plum-700">{t.title}</h1>
          <p className="text-lg text-ink-soft">{t.lead}</p>
        </div>
        <Link href={centerHref(lang)} className="font-semibold text-blue-600 hover:underline">
          {dict.kids.games.back}
        </Link>
      </div>

      {!home.aiReady ? (
        <p role="status" className="rounded-3xl bg-warning-bg p-5 text-lg text-warning">
          {t.aiOff}
        </p>
      ) : home.booksLeftToday === 0 ? (
        <p
          role="status"
          className="rounded-3xl bg-sun-300/40 p-5 text-lg font-semibold text-sun-700"
        >
          {t.noBooksLeft}
        </p>
      ) : (
        <div className="space-y-2">
          <BookMaker
            t={t}
            lang={lang}
            hasFace={home.hasFace}
            bookHref={centerHref(lang, 'books/{id}')}
          />
          <p className="text-sm text-ink-muted">
            {t.booksLeft.replace('{n}', String(home.booksLeftToday))}
          </p>
        </div>
      )}

      <section aria-labelledby="my-books" className="space-y-4">
        <h2 id="my-books" className="font-play text-3xl font-bold text-ink">
          {t.myBooks}
        </h2>
        {home.books.length ? (
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {home.books.map((b) => (
              <li key={b.id}>
                <Link
                  href={centerHref(lang, `books/${b.id}`)}
                  className="block overflow-hidden rounded-3xl bg-white ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lg"
                >
                  <div className="grid aspect-[2/3] place-items-center bg-plum-50">
                    {b.coverVersion > 0 ? (
                      <img
                        src={`/api/play/books/${b.id}/pages/1/image?v=${b.coverVersion}`}
                        alt=""
                        className="size-full object-contain"
                      />
                    ) : b.status === 'DRAWING' ? (
                      <Loader2 aria-hidden="true" className="size-10 animate-spin text-plum-400" />
                    ) : (
                      <BookOpen aria-hidden="true" className="size-12 text-plum-300" />
                    )}
                  </div>
                  <div className="space-y-2 p-4">
                    <h3 className="font-play text-xl font-bold text-ink">{b.title}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Badge
                        tone={
                          b.status === 'READY'
                            ? 'success'
                            : b.status === 'DRAWING'
                              ? 'blue'
                              : 'warning'
                        }
                      >
                        {t.status[b.status]}
                      </Badge>
                      <span className="text-ink-muted">
                        {t.pagesReady.replace('{n}', String(b.readyPages))}
                      </span>
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-3xl bg-white p-6 text-lg ring-1 ring-line">{t.empty}</p>
        )}
      </section>
    </div>
  );
}
