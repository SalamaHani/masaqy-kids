import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Button, Field, Input } from '@masaqy/ui';
import { SiteBanner } from '@/components/site/site-banner';
import { getDictionary, isLocale } from '@/lib/i18n';
import { pageMetadata } from '@/lib/seo';

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ code?: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang } = await params;
  if (!isLocale(lang)) return {};
  const t = (await getDictionary(lang)).site.verify;
  return pageMetadata(lang, '/verify', t.title, t.intro);
}

/** Type a certificate code; a plain GET form, so it works without JavaScript. */
export default async function VerifyPage({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const code = (await searchParams).code?.trim().toUpperCase();
  if (code) redirect(`/${lang}/verify/${encodeURIComponent(code.slice(0, 20))}`);
  const t = (await getDictionary(lang)).site.verify;

  return (
    <div className="space-y-8 pb-10">
      <SiteBanner title={t.title} lead={t.intro} />
      <form
        method="get"
        className="mx-auto flex max-w-xl flex-wrap items-end gap-3 rounded-card bg-white p-6 ring-1 ring-line"
      >
        <div className="min-w-0 flex-1">
          <Field label={t.code} required>
            {(p) => (
              <Input
                {...p}
                name="code"
                dir="ltr"
                autoComplete="off"
                placeholder="MK-XXXX-XXXX"
                maxLength={20}
                required
              />
            )}
          </Field>
        </div>
        <Button type="submit" size="lg">
          {t.check}
        </Button>
      </form>
    </div>
  );
}
