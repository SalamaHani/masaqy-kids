import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CONSENT_TYPES, type ConsentType, type ProjectView } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { ReviewProjectForm } from '../../showcase-forms';

type Props = { params: Promise<{ lang: string; id: string }> };

/** Review one project: its photos and words, the parent's consents right now, and the decision. */
export default async function AdminProject({ params }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [dict, res] = await Promise.all([
    getDictionary(lang),
    asStaff<ProjectView & { consents: Record<ConsentType, boolean> | null }>(
      `/admin/catalog/gallery/${id}`,
    ),
  ]);
  const t = dict.admin;
  if (!res.ok) return res.status === 403 ? <p role="alert">{t.common.noPermission}</p> : notFound();
  const p = res.data;
  const g = t.gallery;

  return (
    <div className="space-y-5">
      <Link
        href={`/${lang}/admin/gallery?status=${p.status === 'WITHDRAWN' ? 'SUBMITTED' : p.status}`}
        className="text-sm font-medium text-blue-600 hover:underline"
      >
        {g.back}
      </Link>
      <header className="space-y-1">
        <h1 className="text-2xl font-bold text-plum-700">{p.title}</h1>
        <p className="text-ink-muted">
          {dict.projectCategories[p.category]} · {g.child.replace('{name}', p.childName)} ·{' '}
          {formatDateTime(p.createdAt, lang)}
        </p>
        <div className="flex flex-wrap gap-2">
          <Badge tone="sky">{g.tabs[p.status as keyof typeof g.tabs] ?? p.status}</Badge>
          {p.status === 'APPROVED' ? (
            <Badge tone={p.publiclyVisible ? 'success' : 'warning'}>
              {p.publiclyVisible ? g.visibleNow : g.hiddenNow}
            </Badge>
          ) : null}
          {p.showName ? <Badge tone="neutral">{g.nameWish}</Badge> : null}
        </div>
      </header>

      <ul className="grid gap-3 sm:grid-cols-2">
        {p.images.map((img) => (
          <li key={img.id}>
            <img
              src={`/api/admin/gallery-images/${img.id}`}
              alt=""
              className="w-full rounded-xl object-cover ring-1 ring-line"
            />
          </li>
        ))}
      </ul>
      {p.description ? (
        <p className="max-w-[70ch] whitespace-pre-line rounded-card border border-line bg-white p-4">
          {p.description}
        </p>
      ) : null}

      <section
        aria-labelledby="consents"
        className="space-y-2 rounded-card border border-line bg-white p-5"
      >
        <h2 id="consents" className="font-bold">
          {g.consents}
        </h2>
        {p.consents ? (
          <ul className="flex flex-wrap gap-2">
            {CONSENT_TYPES.filter((c) => c !== 'PUBLISH_VOICE').map((c) => (
              <li key={c}>
                <Badge tone={p.consents![c] ? 'success' : 'warning'}>
                  {g.consentNames[c]}: {p.consents![c] ? g.yes : g.no}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <p role="alert" className="text-warning">
            {g.consentUnknown}
          </p>
        )}
      </section>

      {p.status === 'WITHDRAWN' ? (
        <p className="rounded-xl bg-paper p-4 text-ink-soft">{g.withdrawn}</p>
      ) : (
        <section className="rounded-card border border-line bg-white p-5">
          <ReviewProjectForm
            t={t}
            lang={lang}
            id={p.id}
            status={p.status}
            showsChild={p.showsChild}
          />
        </section>
      )}
    </div>
  );
}
