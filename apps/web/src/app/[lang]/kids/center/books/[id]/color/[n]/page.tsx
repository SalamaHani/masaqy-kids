import { notFound, redirect } from 'next/navigation';
import type { BookView } from '@masaqy/contracts';
import { PageColorer } from '@/components/books/page-colorer';
import { centerHref } from '@/lib/activities';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild, currentChild } from '@/lib/session';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Colours one page of a coloring book on screen. */
export default async function ColorPage({
  params,
}: {
  params: Promise<{ lang: string; id: string; n: string }>;
}) {
  const { lang, id, n } = await params;
  if (!isLocale(lang) || !UUID.test(id) || !/^[1-7]$/.test(n)) notFound();
  if (!(await currentChild())) redirect(`/${lang}/kids/login`);
  const dict = await getDictionary(lang);
  const t = dict.kids.books;
  const res = await asChild<BookView>(`/play/books/${id}`);
  if (!res.ok) notFound();
  const page = res.data.pages.find((p) => p.n === Number(n));
  const bookHref = centerHref(lang, `books/${id}`);
  if (!page || page.status !== 'READY') redirect(bookHref);

  return (
    <div className="space-y-4">
      <h1 className="font-play text-3xl font-bold text-plum-700">
        {res.data.title} · {t.colorTitle.replace('{n}', n)}
      </h1>
      <PageColorer
        t={t}
        board={dict.kids.board}
        bookId={id}
        n={page.n}
        hasColored={page.hasColored}
        version={page.version}
        bookHref={bookHref}
      />
    </div>
  );
}
