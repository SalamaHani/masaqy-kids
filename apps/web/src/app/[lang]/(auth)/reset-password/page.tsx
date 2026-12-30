import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { ResetForm } from '../forms';

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ token?: string; invite?: string }>;
};

/** Also the landing page for staff invitations (?invite=1): same endpoint, different words. */
export default async function ResetPasswordPage({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { token, invite } = await searchParams;
  const t = (await getDictionary(lang)).auth;
  const isInvite = invite === '1';

  return (
    <>
      <h1 className="text-3xl font-bold text-plum-700">
        {isInvite ? t.reset.inviteTitle : t.reset.title}
      </h1>
      {isInvite ? <p className="mt-4 text-lg text-ink-soft">{t.reset.inviteBody}</p> : null}
      <div className="mt-8">
        {token ? (
          <ResetForm t={t} lang={lang} token={token} />
        ) : (
          <p role="alert" className="text-lg text-danger">
            {t.verify.missing}
          </p>
        )}
      </div>
    </>
  );
}
