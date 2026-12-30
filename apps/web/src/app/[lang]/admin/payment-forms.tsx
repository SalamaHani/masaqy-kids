'use client';

import { useActionState } from 'react';
import { Field, Input } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import type { AdminState } from './actions';
import { Status, Submit } from './admin-forms';
import { refundOrderAction } from './payment-actions';

export function RefundForm({ t, lang, id }: { t: Dictionary['admin']; lang: Locale; id: string }) {
  const [state, action] = useActionState(refundOrderAction, { status: 'idle' } as AdminState);
  return (
    <details className="rounded-xl bg-paper p-3">
      <summary className="cursor-pointer text-sm font-medium text-danger">{t.payments.refund}</summary>
      <form action={action} className="mt-3 space-y-2">
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="id" value={id} />
        <Field label={t.payments.reason} required>
          {(p) => <Input {...p} name="reason" minLength={3} maxLength={300} required />}
        </Field>
        <Submit label={t.payments.refund} intent="danger" />
        <Status state={state} />
      </form>
    </details>
  );
}
