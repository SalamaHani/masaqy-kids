import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@/lib/i18n';
import { safeNext } from '@/lib/session-cookies';
import { LoginForm } from '../forms';

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ next?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  return isLocale(lang) ? { title: (await getDictionary(lang)).auth.login.title } : {};
}

export default async function LoginPage({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const { next } = await searchParams;
  const t = (await getDictionary(lang)).auth;

  return (
    <>
      <h1 className="text-3xl font-bold text-plum-700">{t.login.title}</h1>
      <p className="mt-2 mb-8 text-ink-muted">{t.login.subtitle}</p>
      <LoginForm t={t} lang={lang} next={next ? safeNext(next, lang) : undefined} />
      <p className="mt-8 text-center text-ink-soft">
        {t.login.noAccount}{' '}
        <Link href={`/${lang}/register`} className="font-semibold text-plum-700 hover:underline">
          {t.login.createAccount}
        </Link>
      </p>
    </>
  );
}
