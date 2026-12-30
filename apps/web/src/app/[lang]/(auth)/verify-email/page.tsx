import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { VerifyForm } from '../forms';

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ token?: string }> };

/**
 * Activation needs a click on purpose: email scanners open links automatically,
 * so the GET never changes anything; only the button's POST does.
 */
export default async function VerifyEmailPage({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { token } = await searchParams;
  const t = (await getDictionary(lang)).auth;

  return (
    <>
      <h1 className="text-3xl font-bold text-plum-700">{t.verify.title}</h1>
      {token ? (
        <>
          <p className="mt-4 mb-8 text-lg text-ink-soft">{t.verify.body}</p>
          <VerifyForm t={t} lang={lang} token={token} />
        </>
      ) : (
        <p role="alert" className="mt-4 text-lg text-danger">
          {t.verify.missing}
        </p>
      )}
    </>
  );
}
