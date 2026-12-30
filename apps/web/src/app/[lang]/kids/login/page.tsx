import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { KidsLoginForm } from './kids-login-form';

export default async function KidsLoginPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.kids.login;

  return (
    <div className="mx-auto max-w-md rounded-card bg-white p-6 sm:p-8">
      <h1 className="mb-6 text-center font-play text-3xl font-bold text-plum-700">{t.title}</h1>
      <KidsLoginForm
        lang={lang}
        text={{
          username: t.username,
          usernameHint: t.usernameHint,
          pictures: t.pictures,
          submit: t.submit,
          pad: { chosen: t.chosen, clear: t.clear, pictures: dict.pictures },
        }}
      />
      <p className="mt-6 text-center text-base">
        <Link href={`/${lang}/login`} className="font-medium text-ink-muted hover:underline">
          {t.parent}
        </Link>
      </p>
    </div>
  );
}
