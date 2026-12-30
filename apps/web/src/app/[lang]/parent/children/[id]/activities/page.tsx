import { notFound } from 'next/navigation';
import { Download, ShieldCheck } from 'lucide-react';
import { activityBySlug, type ChildActivityLog, type FacePhotoStatus } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import { FacePhotoCard } from '@/components/books/face-photo-card';
import { formatDate } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asParent } from '@/lib/session';
import { getChild } from '../../../data';

type Props = { params: Promise<{ lang: string; id: string }> };

/**
 * One child's Smart Center log (requirements §5.11): apps used and completed, approximate time,
 * best levels, skills practised and saved works to view or download. About this child only:
 * no ranking, no comparison with other children.
 */
export default async function ChildActivitiesPage({ params }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [dict, child, res, face] = await Promise.all([
    getDictionary(lang),
    getChild(id),
    asParent<ChildActivityLog>(`/activity-log/children/${id}`),
    asParent<FacePhotoStatus>(`/activity-log/faces/${id}`),
  ]);
  const t = dict.parent.activities;
  const skills = dict.kids.center.skills;
  if (!res.ok) return <p role="alert">{res.status === 404 ? t.none : t.error}</p>;
  const log = res.data;
  const min = (n: number) => t.minutes.replace('{n}', String(n));

  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <h2 className="text-xl font-bold text-plum-700">
          {t.title.replace('{name}', child.displayName)}
        </h2>
        <p className="max-w-[70ch] text-ink-soft">{t.lead}</p>
      </div>

      {log.activities.length ? (
        <>
          <dl className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col-reverse rounded-2xl bg-plum-50 p-4">
              <dt className="text-sm text-ink-soft">{t.total}</dt>
              <dd className="text-3xl font-bold text-plum-700">{min(log.totalMinutes)}</dd>
            </div>
            <div className="flex flex-col-reverse rounded-2xl bg-plum-50 p-4">
              <dt className="text-sm text-ink-soft">{t.sessions}</dt>
              <dd className="text-3xl font-bold text-plum-700">
                {log.activities.reduce((n, a) => n + a.sessions, 0)}
              </dd>
            </div>
            <div className="flex flex-col-reverse rounded-2xl bg-plum-50 p-4">
              <dt className="text-sm text-ink-soft">{t.works}</dt>
              <dd className="text-3xl font-bold text-plum-700">{log.artworks.length}</dd>
            </div>
          </dl>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[42rem] text-start text-sm">
              <thead className="text-ink-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="py-2 text-start font-semibold">
                    {t.activity}
                  </th>
                  <th scope="col" className="py-2 text-start font-semibold">
                    {t.sessions}
                  </th>
                  <th scope="col" className="py-2 text-start font-semibold">
                    {t.completed}
                  </th>
                  <th scope="col" className="py-2 text-start font-semibold">
                    {t.total}
                  </th>
                  <th scope="col" className="py-2 text-start font-semibold">
                    {t.level}
                  </th>
                  <th scope="col" className="py-2 text-start font-semibold">
                    {t.resultsDone}
                  </th>
                  <th scope="col" className="py-2 text-start font-semibold">
                    {t.lastUsed}
                  </th>
                </tr>
              </thead>
              <tbody>
                {log.activities.map((a) => (
                  <tr key={a.slug} className="border-b border-line/60">
                    <th scope="row" className="py-3 text-start font-semibold text-ink">
                      {activityBySlug(a.slug)?.name[lang] ?? a.slug}
                    </th>
                    <td className="py-3">{a.sessions}</td>
                    <td className="py-3">{a.completed}</td>
                    <td className="py-3">{min(a.minutes)}</td>
                    <td className="py-3">{a.bestLevel ?? '—'}</td>
                    <td className="py-3">{a.resultsDone || '—'}</td>
                    <td className="py-3">{a.lastUsedAt ? formatDate(a.lastUsedAt, lang) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {log.skills.length ? (
            <section aria-labelledby="skills" className="space-y-3">
              <h3 id="skills" className="text-lg font-bold text-plum-700">
                {t.skills}
              </h3>
              <ul className="flex flex-wrap gap-2">
                {log.skills.map((s) => (
                  <li key={s.skill}>
                    <Badge tone="sky">
                      {skills[s.skill]} · {min(s.minutes)}
                    </Badge>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : (
        <p className="rounded-2xl bg-plum-50 p-4 text-ink-soft">{t.none}</p>
      )}

      <section aria-labelledby="works" className="space-y-3">
        <h3 id="works" className="text-lg font-bold text-plum-700">
          {t.works}
        </h3>
        <p className="flex items-center gap-2 text-sm text-ink-soft">
          <ShieldCheck aria-hidden="true" className="size-4 text-success" />
          {t.private}
        </p>
        {log.artworks.length ? (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {log.artworks.map((w) => (
              <li key={w.id} className="space-y-2 rounded-2xl border border-line p-3">
                <img
                  src={`/api/family/artworks/${w.id}?v=${encodeURIComponent(w.updatedAt)}`}
                  alt={w.title}
                  className="aspect-[4/3] w-full rounded-xl bg-white object-contain ring-1 ring-line"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{w.title}</span>
                  <span className="text-xs text-ink-muted">{formatDate(w.updatedAt, lang)}</span>
                </div>
                <a
                  href={`/api/family/artworks/${w.id}?download=1`}
                  className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:underline"
                >
                  <Download aria-hidden="true" className="size-4" />
                  {t.download}
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-ink-soft">{t.noWorks}</p>
        )}
      </section>

      {face.ok ? (
        <FacePhotoCard
          t={dict.parent.face}
          childId={id}
          name={child.displayName}
          hasFace={face.data.hasFace}
          updatedAt={face.data.updatedAt}
        />
      ) : null}
    </div>
  );
}
