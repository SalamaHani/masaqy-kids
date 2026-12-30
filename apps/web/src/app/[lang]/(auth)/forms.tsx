'use client';

import Link from 'next/link';
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { Button, buttonVariants, Checkbox, Field, Input } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import {
  forgotPasswordAction,
  loginAction,
  registerAction,
  resendVerificationAction,
  resetPasswordAction,
  verifyEmailAction,
  type FormState,
} from './actions';

type T = Dictionary['auth'];
const idle: FormState = { status: 'idle' };

function Submit({ children }: { children: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="lg" className="w-full" disabled={pending} aria-disabled={pending}>
      {pending ? '…' : children}
    </Button>
  );
}

function Message({ state }: { state: FormState }) {
  if (!state.message) return null;
  const ok = state.status === 'success';
  return (
    <p
      role={ok ? 'status' : 'alert'}
      className={`rounded-2xl px-4 py-3 ${ok ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger'}`}
    >
      {state.message}
    </p>
  );
}

const Hidden = ({ lang }: { lang: Locale }) => <input type="hidden" name="lang" value={lang} />;

export function LoginForm({ t, lang, next }: { t: T; lang: Locale; next?: string }) {
  const [state, action] = useActionState(loginAction, idle);
  return (
    <div className="space-y-5">
      <form action={action} className="space-y-5" noValidate>
        <Hidden lang={lang} />
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <Message state={state} />
        <Field label={t.fields.email} required>
          {(p) => (
            <Input
              {...p}
              name="email"
              type="email"
              autoComplete="email"
              dir="ltr"
              defaultValue={state.values?.email}
            />
          )}
        </Field>
        <Field label={t.fields.password} required>
          {(p) => (
            <Input
              {...p}
              name="password"
              type="password"
              autoComplete="current-password"
              dir="ltr"
            />
          )}
        </Field>
        <div className="text-end">
          <Link
            href={`/${lang}/forgot-password`}
            className="font-medium text-blue-600 hover:underline"
          >
            {t.login.forgot}
          </Link>
        </div>
        <Submit>{t.login.submit}</Submit>
      </form>
      {state.code === 'EMAIL_NOT_VERIFIED' ? (
        <ResendForm t={t} lang={lang} email={state.values?.email} compact />
      ) : null}
    </div>
  );
}

export function RegisterForm({ t, lang }: { t: T; lang: Locale }) {
  const [state, action] = useActionState(registerAction, idle);
  const fe = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5" noValidate>
      <Hidden lang={lang} />
      <Message state={state} />
      <Field label={t.fields.name} error={fe.name} required>
        {(p) => <Input {...p} name="name" autoComplete="name" defaultValue={state.values?.name} />}
      </Field>
      <Field label={t.fields.email} error={fe.email} required>
        {(p) => (
          <Input
            {...p}
            name="email"
            type="email"
            autoComplete="email"
            dir="ltr"
            defaultValue={state.values?.email}
          />
        )}
      </Field>
      <Field label={t.fields.phone} hint={t.fields.phoneHint} error={fe.phone} required>
        {(p) => (
          <Input
            {...p}
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            dir="ltr"
            defaultValue={state.values?.phone}
          />
        )}
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label={t.fields.password}
          hint={fe.password ? undefined : t.fields.passwordHint}
          error={fe.password}
          required
        >
          {(p) => (
            <Input {...p} name="password" type="password" autoComplete="new-password" dir="ltr" />
          )}
        </Field>
        <Field label={t.fields.confirmPassword} error={fe.confirmPassword} required>
          {(p) => (
            <Input
              {...p}
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              dir="ltr"
            />
          )}
        </Field>
      </div>
      <fieldset className="space-y-1" aria-describedby={fe.consent ? 'consent-error' : undefined}>
        <Checkbox name="acceptTerms" label={t.fields.acceptTerms} />
        <Checkbox name="acceptPrivacy" label={t.fields.acceptPrivacy} />
        {fe.consent ? (
          <p id="consent-error" role="alert" className="text-sm font-medium text-danger">
            {fe.consent}
          </p>
        ) : null}
      </fieldset>
      <Submit>{t.register.submit}</Submit>
    </form>
  );
}

export function ResendForm({
  t,
  lang,
  email,
  compact,
}: {
  t: T;
  lang: Locale;
  email?: string;
  compact?: boolean;
}) {
  const [state, action] = useActionState(resendVerificationAction, idle);
  return (
    <form action={action} className="space-y-4">
      <Hidden lang={lang} />
      {state.status === 'success' ? <Message state={state} /> : null}
      {compact && email ? (
        <input type="hidden" name="email" value={email} />
      ) : (
        <Field label={t.fields.email} error={state.fieldErrors?.email}>
          {(p) => (
            <Input
              {...p}
              name="email"
              type="email"
              autoComplete="email"
              dir="ltr"
              defaultValue={email}
            />
          )}
        </Field>
      )}
      {state.status === 'error' && state.message ? <Message state={state} /> : null}
      <Button type="submit" intent="soft" className="w-full">
        {compact ? t.resendInline : t.checkEmail.resend}
      </Button>
    </form>
  );
}

export function VerifyForm({ t, lang, token }: { t: T; lang: Locale; token: string }) {
  const [state, action] = useActionState(verifyEmailAction, idle);
  if (state.status === 'success') {
    return (
      <div className="space-y-5">
        <Message state={state} />
        <Link
          href={`/${lang}/login`}
          className={buttonVariants({ size: 'lg', className: 'w-full' })}
        >
          {t.verify.goLogin}
        </Link>
      </div>
    );
  }
  return (
    <div className="space-y-6">
      <form action={action} className="space-y-5">
        <Hidden lang={lang} />
        <input type="hidden" name="token" value={token} />
        <Message state={state} />
        <Submit>{t.verify.submit}</Submit>
      </form>
      {state.status === 'error' ? <ResendForm t={t} lang={lang} /> : null}
    </div>
  );
}

export function ForgotForm({ t, lang }: { t: T; lang: Locale }) {
  const [state, action] = useActionState(forgotPasswordAction, idle);
  if (state.status === 'success') return <Message state={state} />;
  return (
    <form action={action} className="space-y-5" noValidate>
      <Hidden lang={lang} />
      <Message state={state} />
      <Field label={t.fields.email} error={state.fieldErrors?.email} required>
        {(p) => (
          <Input
            {...p}
            name="email"
            type="email"
            autoComplete="email"
            dir="ltr"
            defaultValue={state.values?.email}
          />
        )}
      </Field>
      <Submit>{t.forgot.submit}</Submit>
    </form>
  );
}

export function ResetForm({ t, lang, token }: { t: T; lang: Locale; token: string }) {
  const [state, action] = useActionState(resetPasswordAction, idle);
  const fe = state.fieldErrors ?? {};
  if (state.status === 'success') {
    return (
      <div className="space-y-5">
        <Message state={state} />
        <Link
          href={`/${lang}/login`}
          className={buttonVariants({ size: 'lg', className: 'w-full' })}
        >
          {t.reset.goLogin}
        </Link>
      </div>
    );
  }
  return (
    <form action={action} className="space-y-5" noValidate>
      <Hidden lang={lang} />
      <input type="hidden" name="token" value={token} />
      <Message state={state} />
      <Field
        label={t.fields.newPassword}
        hint={fe.password ? undefined : t.fields.passwordHint}
        error={fe.password}
        required
      >
        {(p) => (
          <Input {...p} name="password" type="password" autoComplete="new-password" dir="ltr" />
        )}
      </Field>
      <Field label={t.fields.confirmPassword} error={fe.confirmPassword} required>
        {(p) => (
          <Input
            {...p}
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            dir="ltr"
          />
        )}
      </Field>
      <Submit>{t.reset.submit}</Submit>
    </form>
  );
}
