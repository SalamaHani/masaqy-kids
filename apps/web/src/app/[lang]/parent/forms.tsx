'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import { AVATARS, CONSENT_TYPES, INTERESTS, SCHOOL_GRADES } from '@masaqy/contracts';
import { Button, Checkbox, Field, Input, Select, cn } from '@masaqy/ui';
import { KidIcon } from '@/components/kid-icon';
import { PicturePad } from '@/components/picture-pad';
import type { Dictionary, Locale } from '@/lib/i18n';
import {
  createChildAction,
  removePinAction,
  setConsentsAction,
  setPinAction,
  updateChildAction,
  withdrawProjectAction,
  startCheckoutAction,
  cancelOrderAction,
  type CheckoutState,
  type ParentFormState,
} from './actions';

type T = Dictionary['parent'];
const idle: ParentFormState = { status: 'idle' };

export interface ChildData {
  id: string;
  displayName: string;
  certificateName?: string;
  birthYear: number;
  ageGroup: string | null;
  schoolGrade: string | null;
  interests: string[];
  avatar: string;
  username: string;
  hasPin: boolean;
}

function Submit({ children, intent }: { children: string; intent?: 'primary' | 'danger' }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" intent={intent} disabled={pending} aria-disabled={pending}>
      {pending ? '…' : children}
    </Button>
  );
}

function Message({ state }: { state: ParentFormState }) {
  if (!state.message) return null;
  const ok = state.status === 'success';
  return (
    <p
      role={ok ? 'status' : 'alert'}
      className={cn(
        'rounded-2xl px-4 py-3',
        ok ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger',
      )}
    >
      {state.message}
    </p>
  );
}

const Hidden = ({ lang, childId }: { lang: Locale; childId?: string }) => (
  <>
    <input type="hidden" name="lang" value={lang} />
    {childId ? <input type="hidden" name="childId" value={childId} /> : null}
  </>
);

export function ChildForm({ t, lang, child }: { t: T; lang: Locale; child?: ChildData }) {
  const [state, action] = useActionState(child ? updateChildAction : createChildAction, idle);
  const fe = state.fieldErrors ?? {};
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 13 }, (_, i) => thisYear - 4 - i); // ages 4..16

  return (
    <form action={action} className="space-y-6" noValidate>
      <Hidden lang={lang} childId={child?.id} />
      <Message state={state} />
      <Field
        label={t.child.displayName}
        hint={t.child.displayNameHint}
        error={fe.displayName}
        required
      >
        {(p) => (
          <Input
            {...p}
            name="displayName"
            maxLength={40}
            defaultValue={child?.displayName}
            autoComplete="off"
          />
        )}
      </Field>
      {child ? (
        <Field
          label={t.child.certificateName}
          hint={t.child.certificateNameHint}
          error={fe.certificateName}
        >
          {(p) => (
            <Input
              {...p}
              name="certificateName"
              maxLength={80}
              defaultValue={child.certificateName}
              autoComplete="off"
            />
          )}
        </Field>
      ) : null}
      <div className="grid gap-6 sm:grid-cols-2">
        <Field label={t.child.birthYear} hint={t.child.birthYearHint} error={fe.birthYear} required>
          {(p) => (
            <Select {...p} name="birthYear" defaultValue={child?.birthYear ?? ''}>
              <option value="" disabled>
                —
              </option>
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t.child.schoolGrade}>
          {(p) => (
            <Select {...p} name="schoolGrade" defaultValue={child?.schoolGrade ?? ''}>
              <option value="">{t.child.none}</option>
              {SCHOOL_GRADES.map((g) => (
                <option key={g} value={g}>
                  {t.grades[g]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>

      <fieldset>
        <legend className="mb-3 font-medium">{t.child.interests}</legend>
        <div className="grid gap-1 sm:grid-cols-2">
          {INTERESTS.map((i) => (
            <Checkbox
              key={i}
              name="interests"
              value={i}
              label={t.interests[i]}
              defaultChecked={child?.interests.includes(i)}
            />
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 font-medium">{t.child.avatar}</legend>
        <p className="mb-3 text-sm text-ink-muted">{t.child.avatarHint}</p>
        <div className="flex flex-wrap gap-3">
          {AVATARS.map((a, i) => (
            <label key={a} className="cursor-pointer">
              <input
                type="radio"
                name="avatar"
                value={a}
                defaultChecked={child ? child.avatar === a : i === 0}
                className="peer sr-only"
              />
              <span className="block rounded-3xl p-1 ring-plum-600 peer-checked:ring-4 peer-focus-visible:outline-3 peer-focus-visible:outline-blue-500">
                <KidIcon name={a} label={t.avatars[a]} className="size-16" />
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <Submit>{child ? t.child.save : t.child.create}</Submit>
    </form>
  );
}

export function PinForm({
  t,
  lang,
  child,
  pictures,
  chosenLabel,
  clearLabel,
}: {
  t: T;
  lang: Locale;
  child: ChildData;
  pictures: Record<string, string>;
  chosenLabel: string;
  clearLabel: string;
}) {
  const [state, action] = useActionState(setPinAction, idle);
  const [removeState, removeAction] = useActionState(removePinAction, idle);
  const hasPin =
    removeState.status === 'success' ? false : child.hasPin || state.status === 'success';

  return (
    <div className="space-y-8">
      <form action={action} className="max-w-md space-y-6">
        <Hidden lang={lang} childId={child.id} />
        <Message state={state} />
        {/* a new key after saving resets the pad */}
        <PicturePad
          key={state.status === 'success' ? 'saved' : 'editing'}
          text={{ chosen: chosenLabel, clear: clearLabel, pictures }}
        />
        <p className="text-sm text-ink-muted">{t.pin.tip}</p>
        <Submit>{t.pin.save}</Submit>
      </form>
      {hasPin ? (
        <form action={removeAction} className="space-y-3 border-t border-line pt-6">
          <Hidden lang={lang} childId={child.id} />
          <Message state={removeState} />
          <p className="text-ink-muted">{t.pin.current}</p>
          <Button type="submit" intent="outline" size="sm">
            {t.pin.remove}
          </Button>
        </form>
      ) : (
        <Message state={removeState} />
      )}
    </div>
  );
}

export function ConsentsForm({
  t,
  lang,
  childId,
  current,
}: {
  t: T;
  lang: Locale;
  childId: string;
  current: Record<string, boolean>;
}) {
  const [state, action] = useActionState(setConsentsAction, idle);
  return (
    <form action={action} className="space-y-4">
      <Hidden lang={lang} childId={childId} />
      <Message state={state} />
      <ul className="divide-y divide-line rounded-card border border-line bg-white">
        {CONSENT_TYPES.map((type) => (
          <li key={type} className="p-4 sm:p-5">
            <Checkbox
              name={type}
              defaultChecked={current[type]}
              label={
                <>
                  <span className="block font-semibold text-ink">
                    {t.privacy.types[type].title}
                  </span>
                  <span className="block text-sm">{t.privacy.types[type].desc}</span>
                </>
              }
            />
          </li>
        ))}
      </ul>
      <Submit>{t.privacy.save}</Submit>
    </form>
  );
}

/** Deletes one project for good (it leaves the gallery, its photos are removed). */
export function WithdrawProjectForm({
  t,
  lang,
  childId,
  projectId,
}: {
  t: T;
  lang: Locale;
  childId: string;
  projectId: string;
}) {
  const [state, action] = useActionState(withdrawProjectAction, idle);
  return (
    <form action={action} className="space-y-2">
      <Hidden lang={lang} childId={childId} />
      <input type="hidden" name="projectId" value={projectId} />
      <Submit intent="danger">{t.work.withdraw}</Submit>
      <Message state={state} />
    </form>
  );
}

/** The checkout form: choose the child, accept the terms, go to payment. */
export function CheckoutForm({
  t,
  lang,
  cohortId,
  children: kids,
  payLabel,
  holdMinutes,
}: {
  t: T;
  lang: Locale;
  cohortId: string;
  children: { id: string; label: string; disabled: boolean }[];
  payLabel: string;
  holdMinutes: number;
}) {
  const [state, action, pending] = useActionState(startCheckoutAction, {
    status: 'idle',
  } as CheckoutState);
  // Controlled on purpose: React resets uncontrolled inputs after every form action,
  // so a validation error would otherwise clear the chosen child and the terms box.
  const [childId, setChildId] = useState('');
  const [terms, setTerms] = useState(false);
  const e = t.enroll;
  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="cohortId" value={cohortId} />
      <fieldset className="space-y-2">
        <legend className="mb-2 font-semibold">{e.child}</legend>
        {kids.map((k) => (
          <label
            key={k.id}
            className={cn(
              'flex items-center gap-3 rounded-2xl border border-line bg-white p-4',
              k.disabled
                ? 'opacity-60'
                : 'cursor-pointer has-[:checked]:border-plum-500 has-[:checked]:ring-2 has-[:checked]:ring-plum-200',
            )}
          >
            <input
              type="radio"
              name="childId"
              value={k.id}
              disabled={k.disabled}
              checked={childId === k.id}
              onChange={() => setChildId(k.id)}
              className="size-5 accent-plum-600"
            />
            <span>{k.label}</span>
          </label>
        ))}
      </fieldset>
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          name="terms"
          checked={terms}
          onChange={(ev) => setTerms(ev.target.checked)}
          className="mt-1 size-5 accent-plum-600"
        />
        <span>
          {e.terms}{' '}
          <a
            href={`/${lang}/terms`}
            target="_blank"
            rel="noopener"
            className="font-semibold text-blue-600 hover:underline"
          >
            {e.termsLink}
          </a>
        </span>
      </label>
      {state.status === 'error' ? (
        <p role="alert" className="rounded-2xl bg-danger-bg px-4 py-3 text-danger">
          {state.message}
        </p>
      ) : null}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? '…' : payLabel}
      </Button>
      <p className="text-sm text-ink-soft">{e.holdNote.replace('{n}', String(holdMinutes))}</p>
      <p className="text-sm text-ink-soft">{e.secureNote}</p>
    </form>
  );
}

export function CancelOrderForm({ t, lang, orderId }: { t: T; lang: Locale; orderId: string }) {
  const [state, action] = useActionState(cancelOrderAction, idle);
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="orderId" value={orderId} />
      <Submit intent="danger">{t.orders.cancel}</Submit>
      <Message state={state} />
    </form>
  );
}
