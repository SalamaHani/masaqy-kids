'use client';

import { useActionState } from 'react';
import { TICKET_BODY_MAX, TICKET_STATUSES, type TicketStatus } from '@masaqy/contracts';
import { Field, Select } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import { Status, Submit } from '../admin-forms';
import type { AdminState } from '../actions';
import { answerTicketAction, ticketStatusAction } from './actions';

type T = Dictionary['admin'];
const idle: AdminState = { status: 'idle' };

export function AnswerForm({ t, lang, id }: { t: T; lang: Locale; id: string }) {
  const [state, action] = useActionState(answerTicketAction, idle);
  const s = t.support;
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={id} />
      <Field label={s.answer} hint={s.answerHint} required>
        {(p) => (
          <textarea
            {...p}
            name="body"
            rows={5}
            maxLength={TICKET_BODY_MAX}
            required
            className="w-full rounded-xl border border-line-strong bg-white p-3"
          />
        )}
      </Field>
      <Status state={state} />
      <Submit label={s.sendAnswer} />
    </form>
  );
}

export function StatusForm({
  t,
  lang,
  id,
  status,
}: {
  t: T;
  lang: Locale;
  id: string;
  status: TicketStatus;
}) {
  const [state, action] = useActionState(ticketStatusAction, idle);
  const s = t.support;
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={id} />
      <Field label={s.status}>
        {(p) => (
          <Select {...p} name="status" defaultValue={status}>
            {TICKET_STATUSES.map((x) => (
              <option key={x} value={x}>
                {s.statuses[x]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Submit label={s.setStatus} />
      {state.status === 'error' ? <Status state={state} /> : null}
    </form>
  );
}
