import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { ForgotForm } from '../forms';

export default async function ForgotPasswordPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).auth;

  return (
    <>
      <h1 className="text-3xl font-bold text-plum-700">{t.forgot.title}</h1>
      <p className="mt-4 mb-8 text-lg text-ink-soft">{t.forgot.body}</p>
      <ForgotForm t={t} lang={lang} />
      <p className="mt-8 text-center">
        <Link href={`/${lang}/login`} className="font-semibold text-plum-700 hover:underline">
          {t.forgot.back}
        </Link>
      </p>
    </>
  );
}
