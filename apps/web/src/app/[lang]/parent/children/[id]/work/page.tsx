import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Award, FileDown } from 'lucide-react';
import type { CertificateView, ProjectView } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { tr } from '@/lib/cms';
import { formatDate } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asParent } from '@/lib/session';
import { WithdrawProjectForm } from '../../../forms';

type Props = { params: Promise<{ lang: string; id: string }> };

/** One child's certificates and projects, with where each project stands on the public gallery. */
export default async function ChildWorkPage({ params }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [dict, certs, projects] = await Promise.all([
    getDictionary(lang),
    asParent<CertificateView[]>('/family/certificates'),
    asParent<ProjectView[]>('/family/projects'),
  ]);
  const t = dict.parent;
  const w = t.work;
  const myCerts = (certs.ok ? certs.data : []).filter((c) => c.childId === id);
  const myProjects = (projects.ok ? projects.data : []).filter((p) => p.childId === id);
  const tone = {
    SUBMITTED: 'sun',
    APPROVED: 'success',
    REJECTED: 'warning',
    WITHDRAWN: 'neutral',
  } as const;

  return (
    <div className="space-y-8">
      <section aria-labelledby="certs" className="space-y-3">
        <h2 id="certs" className="text-xl font-bold text-plum-700">
          {w.certificates}
        </h2>
        {myCerts.length ? (
          <ul className="space-y-3">
            {myCerts.map((c) => (
              <li
                key={c.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line p-4"
              >
                <span className="flex items-center gap-3">
                  <Award aria-hidden="true" className="size-8 text-sun-400" />
                  <span>
                    <span className="block font-semibold">{tr(c.courseName, lang)}</span>
                    <span className="block text-sm text-ink-muted">
                      {formatDate(c.completedAt, lang)} ·{' '}
                      <span dir="ltr">{w.code.replace('{code}', c.code)}</span>
                    </span>
                  </span>
                </span>
                {c.revoked ? (
                  <Badge tone="warning">{w.revoked}</Badge>
                ) : (
                  <a
                    href={`/api/family/certificates/${c.id}`}
                    target="_blank"
                    rel="noopener"
                    className="inline-flex items-center gap-2 font-semibold text-blue-600 hover:underline"
                  >
                    <FileDown aria-hidden="true" className="size-5" />
                    {w.download}
                  </a>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-soft">{w.noCertificates}</p>
        )}
      </section>

      <section aria-labelledby="projects" className="space-y-3">
        <h2 id="projects" className="text-xl font-bold text-plum-700">
          {w.projects}
        </h2>
        <p className="rounded-2xl bg-paper p-4 text-sm text-ink-soft">
          {w.consentHint}{' '}
          <Link
            href={`/${lang}/parent/children/${id}/privacy`}
            className="font-semibold text-blue-600 hover:underline"
          >
            {w.privacyLink}
          </Link>
        </p>
        {myProjects.length ? (
          <ul className="space-y-4">
            {myProjects.map((p) => (
              <li key={p.id} className="space-y-3 rounded-2xl border border-line p-4">
                <div className="flex flex-wrap gap-4">
                  {p.images.map((img) => (
                    <img
                      key={img.id}
                      src={`/api/family/project-images/${img.id}`}
                      alt=""
                      className="size-24 rounded-xl object-cover"
                    />
                  ))}
                </div>
                <div className="space-y-1">
                  <p className="font-semibold">{p.title}</p>
                  <p className="text-sm text-ink-muted">{dict.projectCategories[p.category]}</p>
                  {p.description ? (
                    <p className="text-ink-soft whitespace-pre-line">{p.description}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2 text-sm">
                  <Badge tone={tone[p.status]}>{dict.kids.projects.statuses[p.status]}</Badge>
                  {p.publiclyVisible ? (
                    <Badge tone="sky">{w.visible}</Badge>
                  ) : p.hiddenReason ? (
                    <Badge tone="neutral">{w.reasons[p.hiddenReason]}</Badge>
                  ) : null}
                  {p.publiclyVisible ? (
                    <Badge tone="neutral">{p.nameShown ? w.nameShown : w.nameHidden}</Badge>
                  ) : null}
                </div>
                <WithdrawProjectForm t={t} lang={lang} childId={id} projectId={p.id} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-soft">{w.noProjects}</p>
        )}
      </section>
    </div>
  );
}
