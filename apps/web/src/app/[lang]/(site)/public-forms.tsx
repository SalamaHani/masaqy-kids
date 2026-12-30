'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { AGE_GROUPS, CONTACT_TOPICS, INSTITUTION_TYPES } from '@masaqy/contracts';
import { Button, Checkbox, Field, Input, Select, Textarea } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import { contactAction, partnershipAction, type PublicFormState } from './form-actions';

type T = Dictionary['forms'];
const idle: PublicFormState = { status: 'idle' };

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" disabled={pending}>
      {pending ? '…' : label}
    </Button>
  );
}

function Banner({ state }: { state: PublicFormState }) {
  if (!state.message) return null;
  const ok = state.status === 'success';
  return (
    <p
      role={ok ? 'status' : 'alert'}
      className={
        ok
          ? 'rounded-2xl bg-success-bg px-4 py-3 text-success'
          : 'rounded-2xl bg-danger-bg px-4 py-3 text-danger'
      }
    >
      {state.message}
    </p>
  );
}

/** Invisible to people (off-screen, not focusable, not announced); bots fill it in. */
function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -start-[9999px] h-px w-px overflow-hidden">
      <label>
        Website
        <input type="text" name="website" tabIndex={-1} autoComplete="off" />
      </label>
    </div>
  );
}

const v = (state: PublicFormState, k: string) => {
  const x = state.values?.[k];
  return typeof x === 'string' ? x : undefined;
};

export function ContactForm({ t, lang }: { t: T; lang: Locale }) {
  const [state, action] = useActionState(contactAction, idle);
  if (state.status === 'success') return <Banner state={state} />;
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="relative space-y-5" noValidate>
      <input type="hidden" name="lang" value={lang} />
      <Honeypot />
      <Banner state={state} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t.contact.name} error={fe.name} required>
          {(p) => <Input {...p} name="name" autoComplete="name" defaultValue={v(state, 'name')} />}
        </Field>
        <Field label={t.contact.email} error={fe.email} required>
          {(p) => (
            <Input
              {...p}
              name="email"
              type="email"
              autoComplete="email"
              dir="ltr"
              defaultValue={v(state, 'email')}
            />
          )}
        </Field>
        <Field label={t.contact.phone} error={fe.phone}>
          {(p) => (
            <Input
              {...p}
              name="phone"
              type="tel"
              autoComplete="tel"
              dir="ltr"
              defaultValue={v(state, 'phone')}
            />
          )}
        </Field>
        <Field label={t.contact.topic} error={fe.topic} required>
          {(p) => (
            <Select {...p} name="topic" defaultValue={v(state, 'topic') ?? 'GENERAL'}>
              {CONTACT_TOPICS.map((k) => (
                <option key={k} value={k}>
                  {t.contact.topics[k]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label={t.contact.message} error={fe.message} required>
        {(p) => (
          <Textarea
            {...p}
            name="message"
            rows={5}
            maxLength={3000}
            defaultValue={v(state, 'message')}
          />
        )}
      </Field>
      <Submit label={t.contact.submit} />
    </form>
  );
}

export function PartnershipForm({ t, lang }: { t: T; lang: Locale }) {
  const [state, action] = useActionState(partnershipAction, idle);
  if (state.status === 'success') return <Banner state={state} />;
  const fe = state.fieldErrors ?? {};
  const chosenAges = (state.values?.ageGroups as string[] | undefined) ?? [];
  const p = t.partnership;
  return (
    <form action={action} className="relative space-y-5" noValidate>
      <input type="hidden" name="lang" value={lang} />
      <Honeypot />
      <Banner state={state} />
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={p.institutionName} error={fe.institutionName} required>
          {(f) => (
            <Input
              {...f}
              name="institutionName"
              autoComplete="organization"
              defaultValue={v(state, 'institutionName')}
            />
          )}
        </Field>
        <Field label={p.institutionType} error={fe.institutionType} required>
          {(f) => (
            <Select
              {...f}
              name="institutionType"
              defaultValue={v(state, 'institutionType') ?? 'SCHOOL'}
            >
              {INSTITUTION_TYPES.map((k) => (
                <option key={k} value={k}>
                  {p.types[k]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={p.city} error={fe.city} required>
          {(f) => (
            <Input
              {...f}
              name="city"
              autoComplete="address-level2"
              defaultValue={v(state, 'city')}
            />
          )}
        </Field>
        <Field label={p.contactName} error={fe.contactName} required>
          {(f) => (
            <Input
              {...f}
              name="contactName"
              autoComplete="name"
              defaultValue={v(state, 'contactName')}
            />
          )}
        </Field>
        <Field label={p.phone} error={fe.phone} required>
          {(f) => (
            <Input
              {...f}
              name="phone"
              type="tel"
              autoComplete="tel"
              dir="ltr"
              defaultValue={v(state, 'phone')}
            />
          )}
        </Field>
        <Field label={p.email} error={fe.email} required>
          {(f) => (
            <Input
              {...f}
              name="email"
              type="email"
              autoComplete="email"
              dir="ltr"
              defaultValue={v(state, 'email')}
            />
          )}
        </Field>
        <Field label={p.approxChildren} error={fe.approxChildren} required>
          {(f) => (
            <Input
              {...f}
              name="approxChildren"
              type="number"
              min={1}
              inputMode="numeric"
              defaultValue={v(state, 'approxChildren')}
            />
          )}
        </Field>
        <Field label={p.programType} hint={p.programHint} error={fe.programType} required>
          {(f) => <Input {...f} name="programType" defaultValue={v(state, 'programType')} />}
        </Field>
      </div>
      <fieldset className="min-w-0" aria-describedby={fe.ageGroups ? 'ages-error' : undefined}>
        <legend className="mb-2 font-medium">{p.ageGroups}</legend>
        <div className="grid gap-1 sm:grid-cols-2">
          {AGE_GROUPS.map((a) => (
            <Checkbox
              key={a}
              name="ageGroups"
              value={a}
              label={p.ages[a]}
              defaultChecked={chosenAges.includes(a)}
            />
          ))}
        </div>
        {fe.ageGroups ? (
          <p id="ages-error" role="alert" className="mt-1 text-sm font-medium text-danger">
            {fe.ageGroups}
          </p>
        ) : null}
      </fieldset>
      <Field label={p.message} error={fe.message} required>
        {(f) => (
          <Textarea
            {...f}
            name="message"
            rows={5}
            maxLength={2000}
            defaultValue={v(state, 'message')}
          />
        )}
      </Field>
      <Submit label={p.submit} />
    </form>
  );
}
