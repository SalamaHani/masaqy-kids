import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { CertificateView } from '@masaqy/contracts';
import { Badge, Button, Input } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { formatDate } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { RevokeCertificateForm } from '../showcase-forms';

type Props = { params: Promise<{ lang: string }>; searchParams: Promise<{ code?: string }> };

/** Every issued certificate, newest first, with search by code and revoke. */
export default async function AdminCertificates({ params, searchParams }: Props) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const code = ((await searchParams).code ?? '').trim().slice(0, 20);
  const [dict, res] = await Promise.all([
    getDictionary(lang),
    asStaff<(CertificateView & { revokeReason: string })[]>(
      `/admin/catalog/certificates${code ? `?code=${encodeURIComponent(code)}` : ''}`,
    ),
  ]);
  const t = dict.admin;
  if (!res.ok)
    return <p role="alert">{res.status === 403 ? t.common.noPermission : t.common.error}</p>;
  const c = t.certificates;

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">{c.title}</h1>
        <p className="text-ink-soft">{c.intro}</p>
      </header>
      <form method="get" className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="code">
          {c.search}
        </label>
        <Input
          id="code"
          name="code"
          dir="ltr"
          defaultValue={code}
          placeholder={c.search}
          className="max-w-xs"
        />
        <Button type="submit" size="sm" intent="outline">
          {c.searchButton}
        </Button>
      </form>
      {res.data.length ? (
        <ul className="divide-y divide-line rounded-card border border-line bg-white">
          {res.data.map((x) => (
            <li key={x.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  <span className="block font-semibold">{x.childName}</span>
                  <span className="block text-sm text-ink-muted">
                    {tr(x.courseName, lang)} · {formatDate(x.completedAt, lang)}
                  </span>
                </span>
                <span className="flex flex-wrap items-center gap-3 text-sm">
                  <span dir="ltr" className="font-mono">
                    {x.code}
                  </span>
                  {x.revoked ? (
                    <Badge tone="warning">{c.revoked.replace('{reason}', x.revokeReason)}</Badge>
                  ) : (
                    <a
                      href={`/api/teach/certificates/${x.id}`}
                      target="_blank"
                      rel="noopener"
                      className="font-medium text-blue-600 hover:underline"
                    >
                      {c.open}
                    </a>
                  )}
                  <Link
                    href={`/${lang}/verify/${x.code}`}
                    className="font-medium text-blue-600 hover:underline"
                  >
                    {c.verify}
                  </Link>
                </span>
              </div>
              {x.revoked ? null : <RevokeCertificateForm t={t} lang={lang} id={x.id} />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-ink-muted">{c.none}</p>
      )}
    </div>
  );
}
