import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { RequestDetail } from '../../requests';

export default async function Page({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang, id } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  return (
    <RequestDetail kind="partnerships" id={id} lang={lang} t={dict.admin} forms={dict.forms} />
  );
}
