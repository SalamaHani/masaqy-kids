import Link from 'next/link';
import { notFound } from 'next/navigation';
import { buttonVariants } from '@masaqy/ui';
import { getDictionary, isLocale } from '@/lib/i18n';
import { ChildCard } from '../child-card';
import { getChildren } from '../data';

export default async function ChildrenPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).parent;
  const children = await getChildren();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-bold text-plum-700">{t.home.childrenTitle}</h1>
        <Link href={`/${lang}/parent/children/new`} className={buttonVariants({ size: 'sm' })}>
          {t.home.addChild}
        </Link>
      </div>
      {children.length ? (
        <div className="grid gap-4 md:grid-cols-2">
          {children.map((c) => (
            <ChildCard key={c.id} child={c} t={t} lang={lang} />
          ))}
        </div>
      ) : (
        <p className="text-ink-soft">{t.home.empty}</p>
      )}
    </div>
  );
}
