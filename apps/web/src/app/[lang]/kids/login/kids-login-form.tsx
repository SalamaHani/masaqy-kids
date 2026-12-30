'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { Button, Field, Input } from '@masaqy/ui';
import { PicturePad, type PicturePadText } from '@/components/picture-pad';
import type { Locale } from '@/lib/i18n';
import { kidsLoginAction, type KidsLoginState } from '../actions';

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      intent="action"
      size="lg"
      className="h-control w-full text-xl"
      disabled={pending}
    >
      {pending ? '…' : label}
    </Button>
  );
}

export function KidsLoginForm({
  lang,
  text,
}: {
  lang: Locale;
  text: {
    username: string;
    usernameHint: string;
    pictures: string;
    submit: string;
    pad: PicturePadText;
  };
}) {
  const [state, action] = useActionState(kidsLoginAction, { status: 'idle' } as KidsLoginState);
  return (
    <form action={action} className="space-y-6">
      <input type="hidden" name="lang" value={lang} />
      {state.message ? (
        <p role="alert" className="rounded-2xl bg-danger-bg px-4 py-3 font-semibold text-danger">
          {state.message}
        </p>
      ) : null}
      <Field label={text.username} hint={text.usernameHint} required>
        {(p) => (
          <Input
            {...p}
            name="username"
            dir="ltr"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="username"
            defaultValue={state.username}
            className="text-center text-xl"
          />
        )}
      </Field>
      {/* min-w-0: a fieldset never shrinks below its content by default */}
      <fieldset className="min-w-0">
        <legend className="mb-3 font-semibold">{text.pictures}</legend>
        {/* a failed attempt clears the pad so the child starts fresh */}
        <PicturePad key={state.message ?? 'first'} text={text.pad} />
      </fieldset>
      <Submit label={text.submit} />
    </form>
  );
}
