import Link from 'next/link';
import { notFound } from 'next/navigation';
import { FileText } from 'lucide-react';
import type { LearnerAssignment } from '@masaqy/contracts';
import { Card } from '@masaqy/ui';
import { RichText } from '@/components/cms/sections';
import { AssignmentStatus } from '@/components/kids/assignment-status';
import { SubmissionForm } from '@/components/kids/submission-form';
import { tr } from '@/lib/cms';
import { formatDateTime } from '@/lib/datetime';
import { getDictionary, isLocale } from '@/lib/i18n';
import { asChild } from '@/lib/session';

type Props = { params: Promise<{ lang: string; id: string }> };

/** One assignment in the kids space: what to do, the child's work, and the trainer's feedback. */
export default async function KidsAssignment({ params }: Props) {
  const { lang, id } = await params;
  if (!isLocale(lang) || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const [dict, res] = await Promise.all([
    getDictionary(lang),
    asChild<LearnerAssignment>(`/learn/assignments/${id}`),
  ]);
  if (!res.ok) notFound();
  const a = res.data;
  const t = dict.kids.assignments;
  const s = a.submission;

  return (
    <article className="space-y-6">
      <Link href={`/${lang}/kids`} className="text-lg font-semibold text-blue-600 hover:underline">
        {t.back}
      </Link>
      <Card tone="play" padding="lg" className="space-y-3">
        <p className="text-lg text-ink-soft">{tr(a.courseName, lang)}</p>
        <h1 className="font-play text-4xl font-bold text-plum-700">{tr(a.title, lang)}</h1>
        <div className="flex flex-wrap items-center gap-3">
          <AssignmentStatus a={a} t={t} />
          <span className="text-ink-soft">
            {a.dueAt ? t.due.replace('{date}', formatDateTime(a.dueAt, lang)) : t.noDue}
          </span>
        </div>
      </Card>

      {tr(a.instructions, lang) ? (
        <Card padding="lg">
          <RichText
            text={tr(a.instructions, lang)}
            className="max-w-[65ch] text-xl leading-relaxed"
          />
        </Card>
      ) : null}

      {s?.status === 'REVIEWED' ? (
        <Card padding="lg" className="space-y-3 ring-2 ring-success">
          <p className="font-play text-3xl font-bold text-success">
            {t.score.replace('{score}', String(s.score ?? 0)).replace('{max}', String(a.maxScore))}
          </p>
          {s.feedback ? (
            <div>
              <h2 className="font-semibold">{t.feedback}</h2>
              <p className="mt-1 text-lg whitespace-pre-line">{s.feedback}</p>
            </div>
          ) : null}
        </Card>
      ) : null}

      <Card padding="lg" className="space-y-4">
        <h2 className="font-play text-2xl font-bold text-plum-700">{t.yourWork}</h2>
        {s?.status === 'REVIEWED' ? (
          <div className="space-y-3">
            {s.text ? <p className="text-lg whitespace-pre-line">{s.text}</p> : null}
            <ul className="flex flex-wrap gap-3">
              {s.files.map((f) => (
                <li key={f.id}>
                  <a
                    href={`/api/learn/submission-files/${f.id}`}
                    target="_blank"
                    rel="noopener"
                    className="flex items-center gap-2 rounded-2xl bg-white p-2 pe-3 ring-1 ring-line hover:ring-plum-300"
                  >
                    <FileText aria-hidden="true" className="size-5 text-plum-600" />
                    {f.name}
                  </a>
                </li>
              ))}
            </ul>
            <p className="text-ink-soft">{t.reviewedLocked}</p>
          </div>
        ) : (
          <SubmissionForm
            assignmentId={a.id}
            t={t}
            initialText={s?.text ?? ''}
            initialFiles={s?.files ?? []}
            resubmit={Boolean(s)}
          />
        )}
      </Card>
    </article>
  );
}
