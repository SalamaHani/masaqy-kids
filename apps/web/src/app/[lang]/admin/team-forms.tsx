'use client';

import { useActionState } from 'react';
import { Field, Input, Select } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import type { AdminState } from './actions';
import { Status, Submit } from './admin-forms';
import { inviteStaffAction, setStaffStatusAction } from './team-actions';

type T = Dictionary['admin'];
const idle: AdminState = { status: 'idle' };

export function InviteStaffForm({ t, lang }: { t: T; lang: Locale }) {
  const [state, action] = useActionState(inviteStaffAction, idle);
  const k = t.team;
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="lang" value={lang} />
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={k.name} required>
          {(p) => <Input {...p} name="name" minLength={2} maxLength={120} required />}
        </Field>
        <Field label={k.email} required>
          {(p) => <Input {...p} name="email" type="email" dir="ltr" maxLength={254} required />}
        </Field>
        <Field label={k.role}>
          {(p) => (
            <Select {...p} name="role" defaultValue="TRAINER">
              <option value="TRAINER">{k.roles.TRAINER}</option>
              <option value="ADMIN">{k.roles.ADMIN}</option>
            </Select>
          )}
        </Field>
      </div>
      <Status state={state} />
      <Submit label={k.send} />
    </form>
  );
}

export function StaffStatusForm({
  t,
  lang,
  id,
  disabled,
}: {
  t: T;
  lang: Locale;
  id: string;
  disabled: boolean;
}) {
  const [state, action] = useActionState(setStaffStatusAction, idle);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={disabled ? 'ACTIVE' : 'DISABLED'} />
      <Submit
        label={disabled ? t.team.enable : t.team.disable}
        intent={disabled ? 'primary' : 'danger'}
      />
      <Status state={state} />
    </form>
  );
}
