import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { RegisterForm } from '../forms';

type Props = { params: Promise<{ lang: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: (await getDictionary(lang)).auth.register.title } : {};
}

export default async function RegisterPage({ params }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = (await getDictionary(lang)).auth;

  return (
    <>
      <h1 className="text-3xl font-bold text-plum-700">{t.register.title}</h1>
      <p className="mt-2 mb-8 text-ink-muted">{t.register.subtitle}</p>
      <RegisterForm t={t} lang={lang} />
      <p className="mt-8 text-center text-ink-soft">
        {t.register.haveAccount}{' '}
        <Link href={`/${lang}/login`} className="font-semibold text-plum-700 hover:underline">
          {t.register.signIn}
        </Link>
      </p>
    </>
  );
}
