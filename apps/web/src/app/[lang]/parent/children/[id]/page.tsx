import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { getChild } from '../../data';
import { ChildForm } from '../../forms';

export default async function ChildDetailsPage({
  params,
}: {
  params: Promise<{ lang: string; id: string }>;
}) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).parent;
  const child = await getChild(id);
  return <ChildForm t={t} lang={lang} child={child} />;
}
