import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { ResendForm } from '../forms';

export default async function CheckEmailPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).auth;

  return (
    <>
      <h1 className="text-3xl font-bold text-plum-700">{t.checkEmail.title}</h1>
      <p className="mt-4 text-lg text-ink-soft">{t.checkEmail.body}</p>
      <hr className="my-8 border-line" />
      <p className="mb-4 text-ink-muted">{t.checkEmail.notReceived}</p>
      <ResendForm t={t} lang={lang} />
    </>
  );
}
