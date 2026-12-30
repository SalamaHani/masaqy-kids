import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeCheck, CircleAlert, CircleX } from 'lucide-react';
import { CERTIFICATE_CODE, type CertificateVerification } from '@masaqy/contracts';
import { Button, Field, Input, buttonVariants } from '@masaqy/ui';
import { SiteBanner } from '@/components/site/site-banner';
import { OfflineNotice } from '@/components/site/offline-notice';
import { tr } from '@/lib/cms';
import { formatDate } from '@/lib/datetime';
import { callGateway } from '@/lib/gateway';
import { getDictionary, isLocale } from '@/lib/i18n';
import { isPublicApiOffline } from '@/lib/public-api-mode';

type Props = {
  params: Promise<{ lang: string; code: string }>;
  searchParams: Promise<{ name?: string }>;
};

export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The result for one code: valid or revoked, the course facts, and an optional name check. */
export default async function VerifyResult({ params, searchParams }: Props) {
  const { lang, code: raw } = await params;
  if (!isLocale(lang)) notFound();
  const code = decodeURIComponent(raw).trim().toUpperCase();
  const name = (await searchParams).name?.trim().slice(0, 120) ?? '';
  const dict = await getDictionary(lang);
  const t = dict.site.verify;
  if (isPublicApiOffline) {
    return (
      <div className="space-y-8 pb-10">
        <SiteBanner title={t.title} />
        <OfflineNotice
          title={dict.site.offline.title}
          body={dict.site.offline.certificate}
          href={`/${lang}/verify`}
          action={t.again}
        />
      </div>
    );
  }
  const res = CERTIFICATE_CODE.test(code)
    ? await callGateway<CertificateVerification>(
        `/catalog/certificates/${code}${name ? `?name=${encodeURIComponent(name)}` : ''}`,
      )
    : null;

  if (!res?.ok) {
    return (
      <div className="space-y-8 pb-10">
        <SiteBanner title={t.title} />
        <div className="mx-auto max-w-xl space-y-4 rounded-card bg-white p-6 text-center ring-1 ring-line">
          <CircleAlert aria-hidden="true" className="mx-auto size-12 text-warning" />
          <p role="alert" className="text-lg">
            {t.notFound}
          </p>
          <p dir="ltr" className="font-mono text-ink-muted">
            {code.slice(0, 20)}
          </p>
          <Link href={`/${lang}/verify`} className={buttonVariants({ intent: 'outline' })}>
            {t.again}
          </Link>
        </div>
      </div>
    );
  }
  const v = res.data;
  const facts = [
    { label: t.name, value: v.maskedName },
    { label: t.course, value: tr(v.courseName, lang) },
    { label: t.program, value: tr(v.programName, lang) },
    { label: t.completed, value: formatDate(v.completedAt, lang) },
    { label: t.hours, value: String(v.hours) },
  ];

  return (
    <div className="space-y-8 pb-10">
      <SiteBanner title={t.title} />
      <section className="mx-auto max-w-2xl space-y-6 rounded-card bg-white p-6 ring-1 ring-line sm:p-8">
        <p
          role="status"
          className={`flex items-center gap-3 text-2xl font-bold ${v.valid ? 'text-success' : 'text-danger'}`}
        >
          {v.valid ? (
            <BadgeCheck aria-hidden="true" className="size-9" />
          ) : (
            <CircleX aria-hidden="true" className="size-9" />
          )}
          {v.valid ? t.valid : t.revoked}
        </p>
        <p dir="ltr" className="font-mono text-lg text-ink-soft">
          {v.code}
        </p>
        <dl className="grid gap-3 sm:grid-cols-2">
          {facts.map((f) => (
            <div key={f.label} className="rounded-xl bg-paper p-3">
              <dt className="text-sm text-ink-muted">{f.label}</dt>
              <dd className="text-lg font-semibold">{f.value}</dd>
            </div>
          ))}
        </dl>

        <form method="get" className="space-y-3 border-t border-line pt-5">
          <p className="text-sm text-ink-soft">{t.nameHint}</p>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1">
              <Field label={t.nameCheck}>
                {(p) => <Input {...p} name="name" defaultValue={name} maxLength={120} required />}
              </Field>
            </div>
            <Button type="submit" intent="outline">
              {t.nameButton}
            </Button>
          </div>
          {v.nameMatches === undefined ? null : (
            <p
              role="status"
              className={`rounded-xl px-3 py-2 font-semibold ${v.nameMatches ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger'}`}
            >
              {v.nameMatches ? t.nameYes : t.nameNo}
            </p>
          )}
        </form>
        <Link
          href={`/${lang}/verify`}
          className="text-sm font-medium text-blue-600 hover:underline"
        >
          {t.again}
        </Link>
      </section>
    </div>
  );
}
