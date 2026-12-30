import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { BookHome, BookView } from '@masaqy/contracts';
import { BookViewer } from '@/components/books/book-viewer';
import { KidsNav } from '@/components/kids/kids-ui';
import { centerHref } from '@/lib/activities';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** One coloring book: its seven pages, redraws, colouring and the PDF. */
export default async function Book({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !UUID.test(id)) notFound();
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const dict = await getDictionary(lang);
  const t = dict.kids.books;
  const [book, home] = await Promise.all([
    asChild<BookView>(`/play/books/${id}`),
    asChild<BookHome>('/play/books'),
  ]);
  if (!book.ok) {
    if (book.status === 404) notFound();
    return <p role="alert">{t.error}</p>;
  }

  return (
    <div className="space-y-6">
      <KidsNav t={dict.kids.nav} lang={lang} current="center" />
      <Link
        href={centerHref(lang, 'books')}
        className="font-semibold text-blue-600 hover:underline"
      >
        {t.back}
      </Link>
      <BookViewer
        t={t}
        initial={book.data}
        redrawsLeft={home.ok ? home.data.redrawsLeftToday : 0}
        colorHref={centerHref(lang, `books/${id}/color/{n}`)}
        booksHref={centerHref(lang, 'books')}
      />
    </div>
  );
}
