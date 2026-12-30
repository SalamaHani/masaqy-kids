'use client';

import { useActionState } from 'react';
import type { ColoringCategoryView } from '@masaqy/contracts';
import { Checkbox, Field, Input, Select } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import { Status, Submit } from '../admin-forms';
import type { AdminState } from '../actions';
import { deleteTemplateAction, updateTemplateAction, uploadTemplateAction } from './actions';

type T = Dictionary['admin'];
const idle: AdminState = { status: 'idle' };

export function TemplateUploadForm({
  t,
  lang,
  categories,
}: {
  t: T;
  lang: Locale;
  categories: ColoringCategoryView[];
}) {
  const [state, action] = useActionState(uploadTemplateAction, idle);
  const c = t.coloring;
  return (
    <form
      action={action}
      className="space-y-3"
      key={state.status === 'success' ? state.message : 'form'}
    >
      <input type="hidden" name="lang" value={lang} />
      <Field label={c.file} hint={c.fileHint} required>
        {(p) => (
          <input
            {...p}
            name="file"
            type="file"
            accept="image/svg+xml,.svg"
            className="block w-full text-sm"
          />
        )}
      </Field>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={c.titleAr} required>
          {(p) => <Input {...p} name="titleAr" dir="rtl" maxLength={80} />}
        </Field>
        <Field label={c.titleEn} required>
          {(p) => <Input {...p} name="titleEn" dir="ltr" maxLength={80} />}
        </Field>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={c.category} required>
          {(p) => (
            <Select {...p} name="categoryId">
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name[lang]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={c.ageMin} required>
          {(p) => <Input {...p} name="ageMin" type="number" min={3} max={16} defaultValue={4} />}
        </Field>
        <Field label={c.ageMax} required>
          {(p) => <Input {...p} name="ageMax" type="number" min={3} max={16} defaultValue={10} />}
        </Field>
      </div>
      <Checkbox name="isFree" label={c.isFree} defaultChecked />
      <Status state={state} />
      <Submit label={c.upload} />
    </form>
  );
}

/** One button that sends one change (publish/hide, free/members). */
export function TemplateToggle({
  lang,
  id,
  field,
  value,
  label,
}: {
  lang: Locale;
  id: string;
  field: 'published' | 'isFree';
  value: boolean;
  label: string;
}) {
  const [state, action] = useActionState(updateTemplateAction, idle);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name={field} value={String(value)} />
      <Submit label={label} />
      {state.status === 'error' ? <Status state={state} /> : null}
    </form>
  );
}

export function TemplateDeleteForm({ t, lang, id }: { t: T; lang: Locale; id: string }) {
  const [state, action] = useActionState(deleteTemplateAction, idle);
  return (
    <form action={action} className="space-y-1">
      <input type="hidden" name="lang" value={lang} />
      <input type="hidden" name="id" value={id} />
      <Submit label={t.common.delete} intent="danger" />
      <Status state={state} />
    </form>
  );
}
