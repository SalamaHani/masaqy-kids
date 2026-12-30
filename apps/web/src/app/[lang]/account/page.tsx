import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { Badge, Button, buttonVariants, Card } from '@masaqy/ui';
import { BrandHeader } from '@/components/brand-header';
import { getDictionary, isLocale } from '@/lib/i18n';
import { currentUser } from '@/lib/session';
import { logoutAction } from '../(auth)/actions';

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** Signed-in landing page. Step 6 replaces it with the parent dashboard. */
export default async function AccountPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const dict = await getDictionary(lang);
  const t = dict.auth;

  const me = await currentUser();
  if (!me) redirect(`/${lang}/login?next=/${lang}/account`);

  return (
    <>
      <BrandHeader lang={lang} t={dict} />
      <main data-surface="parent" className="mx-auto max-w-3xl px-4 pb-16 sm:px-6">
        <h1 className="text-3xl font-bold text-plum-700">
          {t.account.welcome.replace('{name}', me.name)}
        </h1>
        <Card className="mt-8">
          <dl className="grid gap-4 sm:grid-cols-[10rem_1fr]">
            <dt className="text-ink-muted">{t.account.email}</dt>
            <dd dir="ltr" className="text-start font-medium">
              {me.email}
            </dd>
            <dt className="text-ink-muted">{t.account.phone}</dt>
            <dd dir="ltr" className="text-start font-medium">
              {me.phone ?? '—'}
            </dd>
            <dt className="text-ink-muted">{t.account.roles}</dt>
            <dd className="flex flex-wrap gap-2">
              {me.roles.map((r) => (
                <Badge key={r}>{t.roles[r as keyof typeof t.roles] ?? r}</Badge>
              ))}
            </dd>
          </dl>
        </Card>
        {me.roles.includes('TRAINER') ? (
          <Link
            href={`/${lang}/trainer`}
            className={buttonVariants({ intent: 'soft', className: 'mt-6 me-2' })}
          >
            {dict.trainer.title}
          </Link>
        ) : null}
        {me.roles.includes('PARENT') ? (
          <Link
            href={`/${lang}/parent`}
            className={buttonVariants({ intent: 'soft', className: 'mt-6' })}
          >
            {dict.parent.nav.home}
          </Link>
        ) : me.roles.includes('TRAINER') ? null : (
          <p className="mt-6 text-ink-muted">{t.account.next}</p>
        )}
        <form action={logoutAction} className="mt-8">
          <input type="hidden" name="lang" value={lang} />
          <Button type="submit" intent="outline">
            {t.account.logout}
          </Button>
        </form>
      </main>
    </>
  );
}
