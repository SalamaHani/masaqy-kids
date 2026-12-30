import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { KidIcon } from '@/components/kid-icon';
import { getDictionary, isLocale } from '@/lib/i18n';
import { ParentNav } from '../../parent-nav';
import { getChild } from '../../data';

export default async function ChildLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ lang: string; id: string }>;
}) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).parent;
  const child = await getChild(id);
  const base = `/${lang}/parent/children/${id}`;

  return (
    <div className="space-y-6">
      <Link href={`/${lang}/parent/children`} className="font-medium text-blue-600 hover:underline">
        {t.child.back}
      </Link>
      <div className="flex items-center gap-4">
        <KidIcon name={child.avatar} className="size-14" />
        <h1 className="text-3xl font-bold text-plum-700">
          {t.child.titleEdit.replace('{name}', child.displayName)}
        </h1>
      </div>
      <ParentNav
        variant="tabs"
        lang={lang}
        label={child.displayName}
        items={[
          { href: base, label: t.child.sections.details, exact: true },
          { href: `${base}/pin`, label: t.child.sections.pin },
          { href: `${base}/privacy`, label: t.child.sections.privacy },
          { href: `${base}/work`, label: t.child.sections.work },
          { href: `${base}/activities`, label: t.child.sections.activities },
          { href: `${base}/delete`, label: t.child.sections.delete },
        ]}
      />
      <div className="rounded-card border border-line bg-white p-6 sm:p-8">{children}</div>
    </div>
  );
}
