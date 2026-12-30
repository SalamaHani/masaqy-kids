'use client';

import { useActionState } from 'react';
import { SUPPORT_CATEGORIES, TICKET_BODY_MAX, TICKET_SUBJECT_MAX } from '@masaqy/contracts';
import { Button, Field, Input, Select } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import { openTicketAction, replyTicketAction, type SupportState } from './actions';

type T = Dictionary['support'];
const idle: SupportState = { status: 'idle' };

function Alert({ state }: { state: SupportState }) {
  return state.status === 'error' ? (
    <p role="alert" className="rounded-xl bg-danger-bg p-3 font-semibold text-danger">
      {state.message}
    </p>
  ) : null;
}

const area =
  'w-full rounded-xl border border-line-strong bg-white p-3 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-600/30';

export function NewTicketForm({
  t,
  lang,
  kids,
}: {
  t: T;
  lang: Locale;
  kids: { id: string; name: string }[];
}) {
  const [state, action, pending] = useActionState(openTicketAction, idle);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang} />
      <Field label={t.subject} required>
        {(p) => (
          <Input {...p} name="subject" minLength={3} maxLength={TICKET_SUBJECT_MAX} required />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.category} required>
          {(p) => (
            <Select {...p} name="category" defaultValue="OTHER">
              {SUPPORT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t.categories[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t.child}>
          {(p) => (
            <Select {...p} name="childId" defaultValue="">
              <option value="">{t.noChild}</option>
              {kids.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label={t.body} hint={t.bodyHint} required>
        {(p) => (
          <textarea
            {...p}
            name="body"
            rows={5}
            minLength={10}
            maxLength={TICKET_BODY_MAX}
            required
            className={area}
          />
        )}
      </Field>
      <Alert state={state} />
      <Button type="submit" disabled={pending}>
        {t.send}
      </Button>
    </form>
  );
}

export function ReplyForm({ t, lang, id }: { t: T; lang: Locale; id: string }) {
  const [state, action, pending] = useActionState(replyTicketAction, idle);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={id} />
      <Field label={t.reply} hint={t.bodyHint} required>
        {(p) => (
          <textarea
            {...p}
            name="body"
            rows={4}
            maxLength={TICKET_BODY_MAX}
            required
            className={area}
          />
        )}
      </Field>
      <Alert state={state} />
      <Button type="submit" disabled={pending}>
        {t.sendReply}
      </Button>
    </form>
  );
}
