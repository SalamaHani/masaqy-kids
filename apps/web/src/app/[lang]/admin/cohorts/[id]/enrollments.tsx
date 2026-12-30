import type { AdminEnrollment } from '@masaqy/contracts';
import { Badge, Button, Field, Input, Progress } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import { CancelEnrollmentForm, EnrollChildForm } from '../../lesson-forms';

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

/**
 * Children in a group, and manual enrollment: find the parent by email, pick one of their
 * children. Child data is read from identity only when staff search (each lookup is audited there).
 */
export async function EnrollmentsSection({
  t,
  lang,
  cohortId,
  parentEmail,
  enrolled,
}: {
  t: Dictionary['admin'];
  lang: Locale;
  cohortId: string;
  parentEmail?: string;
  enrolled?: boolean;
}) {
  const e = t.enrollments;
  const list = await asStaff<AdminEnrollment[]>(`/admin/catalog/cohorts/${cohortId}/enrollments`);
  if (!list.ok) return null; // no enrollments.read: the section is simply not shown

  const email = parentEmail && EMAIL.test(parentEmail) ? parentEmail.toLowerCase() : undefined;
  let parent: { id: string; name: string } | null = null;
  let kids: { id: string; label: string }[] = [];
  if (email) {
    const found = await asStaff<{ items: { id: string; name: string; email: string }[] }>(
      `/admin/users?role=PARENT&q=${encodeURIComponent(email)}&take=5`,
    );
    const p = found.ok ? found.data.items.find((u) => u.email === email) : undefined;
    if (p) {
      parent = { id: p.id, name: p.name };
      const children = await asStaff<{ id: string; displayName: string; ageGroup: string }[]>(
        `/admin/users/${p.id}/children`,
      );
      kids = children.ok
        ? children.data.map((c) => ({ id: c.id, label: `${c.displayName} (${c.ageGroup})` }))
        : [];
    }
  }

  return (
    <section
      id="enrollments"
      aria-labelledby="enrollments-title"
      className="space-y-4 rounded-card border border-line bg-white p-5"
    >
      <h2 id="enrollments-title" className="text-lg font-bold">
        {e.title} ({list.data.filter((x) => x.status !== 'CANCELLED').length})
      </h2>
      {enrolled ? (
        <p role="status" className="rounded-xl bg-success-bg px-3 py-2 text-sm text-success">
          {e.enrolled}
        </p>
      ) : null}
      {list.data.length ? (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {list.data.map((x) => (
            <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
              <span className="font-medium">{x.childName}</span>
              <span className="flex flex-wrap items-center gap-3 text-sm">
                <span className="w-32">
                  <Progress value={x.progressPercent} label={`${e.progress}: ${x.childName}`} />
                </span>
                <span className="text-ink-muted">{x.progressPercent}%</span>
                <Badge tone={x.status === 'CANCELLED' ? 'neutral' : 'success'}>
                  {e.statuses[x.status]}
                </Badge>
                <Badge tone="sky">{e.sources[x.source]}</Badge>
                {x.status === 'ACTIVE' ? (
                  <CancelEnrollmentForm t={t} lang={lang} cohortId={cohortId} id={x.id} />
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">{e.none}</p>
      )}

      <div className="space-y-3 rounded-xl bg-paper p-4">
        <h3 className="font-semibold">{e.add}</h3>
        <p className="text-sm text-ink-muted">{e.addHint}</p>
        {/* a GET form: the search result has its own address and needs no JavaScript */}
        <form
          method="get"
          action={`/${lang}/admin/cohorts/${cohortId}#enrollments`}
          className="flex flex-wrap items-end gap-3"
        >
          <Field label={e.parentEmail} className="min-w-64">
            {(p) => (
              <Input {...p} name="parent" type="email" dir="ltr" defaultValue={email} required />
            )}
          </Field>
          <Button type="submit" size="sm" intent="soft">
            {e.find}
          </Button>
        </form>
        {email && !parent ? <p className="text-sm text-danger">{e.parentNotFound}</p> : null}
        {parent && !kids.length ? <p className="text-sm text-ink-muted">{e.noChildren}</p> : null}
        {parent && kids.length ? (
          <div className="space-y-2">
            <p className="text-sm">{parent.name}</p>
            <EnrollChildForm
              t={t}
              lang={lang}
              cohortId={cohortId}
              parentId={parent.id}
              children={kids}
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}
