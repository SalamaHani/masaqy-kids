import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonVariants } from '@masaqy/ui';
import { getDictionary, isLocale } from '@/lib/i18n';
import { currentUser } from '@/lib/session';
import { ChildCard } from './child-card';
import { getChildren } from './data';

export default async function ParentHome({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).parent;
  const [me, children] = await Promise.all([currentUser(), getChildren()]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold text-plum-700">
          {t.home.title.replace('{name}', me?.name ?? '')}
        </h1>
        <p className="mt-2 text-ink-soft">{t.home.subtitle}</p>
      </div>

      <section aria-labelledby="kids-title" className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 id="kids-title" className="text-2xl font-bold">
            {t.home.childrenTitle}
          </h2>
          {children.length ? (
            <Link
              href={`/${lang}/parent/children/new`}
              className={buttonVariants({ intent: 'soft', size: 'sm' })}
            >
              {t.home.addChild}
            </Link>
          ) : null}
        </div>
        {children.length ? (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              {children.map((c) => (
                <ChildCard key={c.id} child={c} t={t} lang={lang} />
              ))}
            </div>
            <p className="text-sm text-ink-muted">{t.home.openKidsHint}</p>
          </>
        ) : (
          <div className="rounded-card border-2 border-dashed border-line-strong p-8 text-center">
            <p className="mx-auto max-w-[55ch] text-ink-soft">{t.home.empty}</p>
            <Link
              href={`/${lang}/parent/children/new`}
              className={buttonVariants({ className: 'mt-6' })}
            >
              {t.home.addChild}
            </Link>
          </div>
        )}
      </section>

      <p className="rounded-card bg-plum-50 p-5 text-plum-700">{t.home.comingNext}</p>
    </div>
  );
}
