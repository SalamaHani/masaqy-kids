import { notFound } from 'next/navigation';
import type { ProjectView } from '@masaqy/contracts';
import { Badge, Card } from '@masaqy/ui';
import { KidsNav } from '@/components/kids/kids-ui';
import { ProjectForm } from '@/components/kids/project-form';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild } from '@/lib/session';

/** The child's projects: what they sent, where each stands, and a form for a new one. */
export default async function KidsProjects({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const [dict, res] = await Promise.all([
    getDictionary(lang),
    asChild<ProjectView[]>('/learn/projects'),
  ]);
  const t = dict.kids.projects;
  const list = res.ok ? res.data : [];
  const tone = {
    SUBMITTED: 'sun',
    APPROVED: 'success',
    REJECTED: 'warning',
    WITHDRAWN: 'neutral',
  } as const;

  return (
    <div className="space-y-6">
      <KidsNav t={dict.kids.nav} lang={lang} current="projects" />
      <div>
        <h1 className="font-play text-4xl font-bold text-plum-700">{t.title}</h1>
        <p className="mt-2 max-w-[65ch] text-lg text-ink-soft">{t.intro}</p>
      </div>

      {list.length ? (
        <ul className="grid gap-4 md:grid-cols-2">
          {list.map((p) => (
            <li key={p.id}>
              <Card padding="lg" className="flex h-full gap-4">
                {p.images[0] ? (
                  <img
                    src={`/api/learn/project-images/${p.images[0].id}`}
                    alt=""
                    className="size-24 shrink-0 rounded-2xl object-cover"
                  />
                ) : null}
                <div className="space-y-2">
                  <h2 className="font-play text-xl font-bold">{p.title}</h2>
                  <p className="text-sm text-ink-muted">{dict.projectCategories[p.category]}</p>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={tone[p.status]}>{t.statuses[p.status]}</Badge>
                    {p.status === 'APPROVED' ? (
                      <Badge tone={p.publiclyVisible ? 'sky' : 'neutral'}>
                        {p.publiclyVisible ? t.public : t.notPublic}
                      </Badge>
                    ) : null}
                  </div>
                  {p.reviewNote ? (
                    <p className="text-ink-soft">{t.note.replace('{note}', p.reviewNote)}</p>
                  ) : null}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-2xl bg-white p-5 text-lg text-ink-soft ring-1 ring-line">{t.none}</p>
      )}

      <Card padding="lg" className="space-y-4">
        <h2 className="font-play text-2xl font-bold text-plum-700">{t.new}</h2>
        <ProjectForm t={t} categories={dict.projectCategories} />
      </Card>
    </div>
  );
}
