import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { ChildForm } from '../../forms';

export default async function NewChildPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).parent;

  return (
    <div className="max-w-2xl space-y-6">
      <Link href={`/${lang}/parent/children`} className="font-medium text-blue-600 hover:underline">
        {t.child.back}
      </Link>
      <h1 className="text-3xl font-bold text-plum-700">{t.child.titleNew}</h1>
      <div className="rounded-card border border-line bg-white p-6 sm:p-8">
        <ChildForm t={t} lang={lang} />
      </div>
    </div>
  );
}
