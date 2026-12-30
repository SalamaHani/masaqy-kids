import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { RequestsList } from '../requests';

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ status?: string; cursor?: string }>;
};

export default async function Page({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { status, cursor } = await searchParams;
  const dict = await getDictionary(lang);
  return (
    <RequestsList
      kind="partnerships"
      lang={lang}
      t={dict.admin}
      forms={dict.forms}
      status={status}
      cursor={cursor}
    />
  );
}
