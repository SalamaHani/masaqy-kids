'use client';

import { useActionState } from 'react';
import { Button, Checkbox, Field, Input, Textarea } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import type { AdminState } from './actions';
import { Status, Submit } from './admin-forms';
import { reviewProjectAction, revokeCertificateAction } from './showcase-actions';

type T = Dictionary['admin'];
const idle: AdminState = { status: 'idle' };

/** Approve or reject one project; the "shows the child" box decides if photo consent is needed. */
export function ReviewProjectForm({
  t,
  lang,
  id,
  status,
  showsChild,
}: {
  t: T;
  lang: Locale;
  id: string;
  status: string;
  showsChild: boolean;
}) {
  const [state, action, pending] = useActionState(reviewProjectAction, idle);
  const g = t.gallery;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={id} />
      <Checkbox name="showsChild" label={g.showsChild} defaultChecked={showsChild} />
      <Field label={g.note}>
        {(p) => <Textarea {...p} name="note" rows={2} maxLength={500} />}
      </Field>
      <Status state={state} />
      <div className="flex flex-wrap gap-3">
        {status !== 'APPROVED' ? (
          <Button type="submit" name="decision" value="APPROVE" disabled={pending}>
            {g.approve}
          </Button>
        ) : null}
        <Button type="submit" name="decision" value="REJECT" intent="danger" disabled={pending}>
          {status === 'APPROVED' ? g.unpublish : g.reject}
        </Button>
      </div>
    </form>
  );
}

export function RevokeCertificateForm({ t, lang, id }: { t: T; lang: Locale; id: string }) {
  const [state, action] = useActionState(revokeCertificateAction, idle);
  return (
    <details className="rounded-xl bg-paper p-3">
      <summary className="cursor-pointer text-sm font-medium text-danger">
        {t.certificates.revoke}
      </summary>
      <form action={action} className="mt-3 space-y-2">
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="id" value={id} />
        <Field label={t.certificates.reason} required>
          {(p) => <Input {...p} name="reason" minLength={3} maxLength={300} required />}
        </Field>
        <Submit label={t.certificates.revoke} intent="danger" />
        <Status state={state} />
      </form>
    </details>
  );
}
