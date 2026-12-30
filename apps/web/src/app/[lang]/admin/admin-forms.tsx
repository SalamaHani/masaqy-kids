'use client';

import { useActionState, useState } from 'react';
import { useFormStatus } from 'react-dom';
import type {
  CardsContent,
  CmsLink,
  CmsSection,
  CtaContent,
  HeroContent,
  Localized,
  TextContent,
} from '@masaqy/contracts';
import { FAQ_CATEGORIES, REQUEST_STATUSES } from '@masaqy/contracts';
import { Button, Checkbox, Field, Input, Select, Textarea, cn } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import {
  deleteMediaAction,
  saveFaqAction,
  saveSettingsAction,
  updatePageAction,
  updateRequestAction,
  updateSectionAction,
  uploadMediaAction,
  type AdminState,
} from './actions';

type T = Dictionary['admin'];
const idle: AdminState = { status: 'idle' };

export interface MediaOption {
  id: string;
  label: string;
}

export function Submit({ label, intent }: { label: string; intent?: 'primary' | 'danger' }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" intent={intent} disabled={pending}>
      {pending ? '…' : label}
    </Button>
  );
}

export function Status({ state }: { state: AdminState }) {
  if (!state.message) return null;
  const ok = state.status === 'success';
  return (
    <div
      role={ok ? 'status' : 'alert'}
      className={cn(
        'rounded-xl px-3 py-2 text-sm',
        ok ? 'bg-success-bg text-success' : 'bg-danger-bg text-danger',
      )}
    >
      <p>{state.message}</p>
      {state.errors?.length ? (
        <ul className="mt-1 list-disc ps-5" dir="ltr">
          {state.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

const Hidden = ({ fields }: { fields: Record<string, string> }) => (
  <>
    {Object.entries(fields).map(([k, v]) => (
      <input key={k} type="hidden" name={k} value={v} />
    ))}
  </>
);

// ---------- bilingual inputs ----------

export function LocalizedInput({
  t,
  label,
  value,
  onChange,
  multiline,
  hint,
}: {
  t: T;
  label: string;
  value: Localized;
  onChange: (v: Localized) => void;
  multiline?: boolean;
  hint?: string;
}) {
  const Control = multiline ? Textarea : Input;
  return (
    <fieldset className="min-w-0 space-y-2 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      {hint ? <p className="text-xs text-ink-muted">{hint}</p> : null}
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t.common.arabic}>
          {(p) => (
            <Control
              {...p}
              dir="rtl"
              lang="ar"
              value={value.ar}
              onChange={(e) => onChange({ ...value, ar: e.target.value })}
              rows={multiline ? 5 : undefined}
            />
          )}
        </Field>
        <Field label={t.common.english} hint={t.common.englishHint}>
          {(p) => (
            <Control
              {...p}
              dir="ltr"
              lang="en"
              value={value.en}
              onChange={(e) => onChange({ ...value, en: e.target.value })}
              rows={multiline ? 5 : undefined}
            />
          )}
        </Field>
      </div>
    </fieldset>
  );
}

function LinkInput({
  t,
  label,
  value,
  onChange,
}: {
  t: T;
  label: string;
  value: CmsLink;
  onChange: (v: CmsLink) => void;
}) {
  const f = t.pages.fields;
  return (
    <fieldset className="min-w-0 space-y-3 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      <LocalizedInput
        t={t}
        label={f.label}
        value={value.label}
        onChange={(label) => onChange({ ...value, label })}
      />
      <Field label={f.href}>
        {(p) => (
          <Input
            {...p}
            dir="ltr"
            value={value.href}
            onChange={(e) => onChange({ ...value, href: e.target.value })}
          />
        )}
      </Field>
    </fieldset>
  );
}

function OptionalLink({
  t,
  label,
  value,
  onChange,
}: {
  t: T;
  label: string;
  value?: CmsLink;
  onChange: (v?: CmsLink) => void;
}) {
  const f = t.pages.fields;
  if (!value) {
    return (
      <Button
        type="button"
        intent="ghost"
        size="sm"
        onClick={() => onChange({ label: { ar: '', en: '' }, href: '/' })}
      >
        {f.addButton}: {label}
      </Button>
    );
  }
  return (
    <div className="space-y-2">
      <LinkInput t={t} label={label} value={value} onChange={onChange} />
      <Button type="button" intent="ghost" size="sm" onClick={() => onChange(undefined)}>
        {f.removeButton}
      </Button>
    </div>
  );
}

export function MediaPicker({
  t,
  value,
  onChange,
  media,
}: {
  t: T;
  value?: string;
  onChange: (v?: string) => void;
  media: MediaOption[];
}) {
  return (
    <Field label={t.pages.fields.image}>
      {(p) => (
        <Select {...p} value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
          <option value="">{t.common.none}</option>
          {media.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </Select>
      )}
    </Field>
  );
}

// ---------- section editor ----------

const omitUndefined = <O extends object>(o: O): O =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as O;

export function SectionEditor({
  t,
  lang,
  pageKey,
  section,
  media,
}: {
  t: T;
  lang: Locale;
  pageKey: string;
  section: CmsSection;
  media: MediaOption[];
}) {
  const [state, action] = useActionState(updateSectionAction, idle);
  const [content, setContent] = useState(section.content);
  const f = t.pages.fields;

  let fields: React.ReactNode;
  if (section.type === 'HERO') {
    const c = content as HeroContent;
    const set = (patch: Partial<HeroContent>) => setContent(omitUndefined({ ...c, ...patch }));
    fields = (
      <>
        <LocalizedInput
          t={t}
          label={f.heading}
          value={c.heading}
          onChange={(heading) => set({ heading })}
        />
        <LocalizedInput
          t={t}
          label={f.body}
          value={c.body}
          onChange={(body) => set({ body })}
          multiline
        />
        <OptionalLink
          t={t}
          label={f.primary}
          value={c.primary}
          onChange={(primary) => set({ primary })}
        />
        <OptionalLink
          t={t}
          label={f.secondary}
          value={c.secondary}
          onChange={(secondary) => set({ secondary })}
        />
        <MediaPicker
          t={t}
          value={c.mediaId}
          onChange={(mediaId) => set({ mediaId })}
          media={media}
        />
      </>
    );
  } else if (section.type === 'TEXT') {
    const c = content as TextContent;
    fields = (
      <>
        <LocalizedInput
          t={t}
          label={f.heading}
          value={c.heading}
          onChange={(heading) => setContent({ ...c, heading })}
        />
        <LocalizedInput
          t={t}
          label={f.body}
          hint={f.bodyHint}
          value={c.body}
          onChange={(body) => setContent({ ...c, body })}
          multiline
        />
      </>
    );
  } else if (section.type === 'CTA') {
    const c = content as CtaContent;
    fields = (
      <>
        <LocalizedInput
          t={t}
          label={f.heading}
          value={c.heading}
          onChange={(heading) => setContent({ ...c, heading })}
        />
        <LocalizedInput
          t={t}
          label={f.body}
          value={c.body}
          onChange={(body) => setContent({ ...c, body })}
          multiline
        />
        <LinkInput
          t={t}
          label={f.link}
          value={c.link}
          onChange={(link) => setContent({ ...c, link })}
        />
      </>
    );
  } else {
    const c = content as CardsContent;
    const setItems = (items: CardsContent['items']) => setContent({ ...c, items });
    fields = (
      <>
        <LocalizedInput
          t={t}
          label={f.heading}
          value={c.heading}
          onChange={(heading) => setContent({ ...c, heading })}
        />
        <LocalizedInput
          t={t}
          label={f.intro}
          value={c.intro ?? { ar: '', en: '' }}
          onChange={(intro) => setContent({ ...c, intro })}
        />
        <div className="space-y-3">
          <p className="font-semibold">{f.items}</p>
          {c.items.map((item, i) => (
            <div key={i} className="space-y-2 rounded-xl bg-paper p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">
                  {f.item.replace('{n}', String(i + 1))}
                </span>
                <div className="flex gap-1">
                  <Button
                    type="button"
                    size="sm"
                    intent="ghost"
                    disabled={i === 0}
                    aria-label={t.common.moveUp}
                    onClick={() => {
                      const a = [...c.items];
                      [a[i - 1], a[i]] = [a[i]!, a[i - 1]!];
                      setItems(a);
                    }}
                  >
                    ↑
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    intent="ghost"
                    disabled={i === c.items.length - 1}
                    aria-label={t.common.moveDown}
                    onClick={() => {
                      const a = [...c.items];
                      [a[i + 1], a[i]] = [a[i]!, a[i + 1]!];
                      setItems(a);
                    }}
                  >
                    ↓
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    intent="ghost"
                    onClick={() => setItems(c.items.filter((_, j) => j !== i))}
                  >
                    {f.removeItem}
                  </Button>
                </div>
              </div>
              <LocalizedInput
                t={t}
                label={f.title}
                value={item.title}
                onChange={(title) =>
                  setItems(c.items.map((x, j) => (j === i ? { ...x, title } : x)))
                }
              />
              <LocalizedInput
                t={t}
                label={f.body}
                value={item.body}
                onChange={(body) => setItems(c.items.map((x, j) => (j === i ? { ...x, body } : x)))}
                multiline
              />
              <MediaPicker
                t={t}
                value={item.mediaId}
                media={media}
                onChange={(mediaId) =>
                  setItems(c.items.map((x, j) => (j === i ? omitUndefined({ ...x, mediaId }) : x)))
                }
              />
            </div>
          ))}
          <Button
            type="button"
            size="sm"
            intent="soft"
            disabled={c.items.length >= 24}
            onClick={() =>
              setItems([...c.items, { title: { ar: '', en: '' }, body: { ar: '', en: '' } }])
            }
          >
            {f.addItem}
          </Button>
        </div>
      </>
    );
  }

  return (
    <form action={action} className="space-y-4">
      <Hidden fields={{ lang, pageKey, id: section.id, content: JSON.stringify(content) }} />
      {fields}
      <Checkbox name="visible" label={t.pages.showSection} defaultChecked={section.visible} />
      <Status state={state} />
      <Submit label={t.common.save} />
    </form>
  );
}

// ---------- page details ----------

export function PageMetaForm({
  t,
  lang,
  page,
}: {
  t: T;
  lang: Locale;
  page: { key: string; title: Localized; description: Localized; published: boolean };
}) {
  const [state, action] = useActionState(updatePageAction, idle);
  return (
    <form action={action} className="space-y-4">
      <Hidden fields={{ lang, pageKey: page.key }} />
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={`${t.pages.pageTitle} · ${t.common.arabic}`}>
          {(p) => <Input {...p} name="titleAr" defaultValue={page.title.ar} dir="rtl" />}
        </Field>
        <Field label={`${t.pages.pageTitle} · ${t.common.english}`}>
          {(p) => <Input {...p} name="titleEn" defaultValue={page.title.en} dir="ltr" />}
        </Field>
        <Field label={`${t.pages.description} · ${t.common.arabic}`}>
          {(p) => (
            <Textarea
              {...p}
              name="descriptionAr"
              defaultValue={page.description.ar}
              rows={2}
              dir="rtl"
            />
          )}
        </Field>
        <Field label={`${t.pages.description} · ${t.common.english}`}>
          {(p) => (
            <Textarea
              {...p}
              name="descriptionEn"
              defaultValue={page.description.en}
              rows={2}
              dir="ltr"
            />
          )}
        </Field>
      </div>
      <Checkbox name="published" label={t.pages.publish} defaultChecked={page.published} />
      <Status state={state} />
      <Submit label={t.common.save} />
    </form>
  );
}

// ---------- FAQ ----------

export interface FaqData {
  id: string;
  category: string;
  question: Localized;
  answer: Localized;
  position: number;
  published: boolean;
}

export function FaqForm({ t, lang, item }: { t: T; lang: Locale; item?: FaqData }) {
  const [state, action] = useActionState(saveFaqAction, idle);
  return (
    <form action={action} className="space-y-3">
      <Hidden fields={{ lang, ...(item ? { id: item.id } : {}) }} />
      <div className="grid gap-3 md:grid-cols-[1fr_8rem]">
        <Field label={t.faq.category}>
          {(p) => (
            <Select {...p} name="category" defaultValue={item?.category ?? 'GENERAL'}>
              {FAQ_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t.faq.categories[c]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t.faq.position}>
          {(p) => (
            <Input
              {...p}
              name="position"
              type="number"
              min={0}
              defaultValue={item?.position ?? 0}
            />
          )}
        </Field>
      </div>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={`${t.faq.question} · ${t.common.arabic}`} required>
          {(p) => <Input {...p} name="questionAr" defaultValue={item?.question.ar} dir="rtl" />}
        </Field>
        <Field label={`${t.faq.question} · ${t.common.english}`}>
          {(p) => <Input {...p} name="questionEn" defaultValue={item?.question.en} dir="ltr" />}
        </Field>
        <Field label={`${t.faq.answer} · ${t.common.arabic}`} required>
          {(p) => (
            <Textarea {...p} name="answerAr" defaultValue={item?.answer.ar} rows={3} dir="rtl" />
          )}
        </Field>
        <Field label={`${t.faq.answer} · ${t.common.english}`}>
          {(p) => (
            <Textarea {...p} name="answerEn" defaultValue={item?.answer.en} rows={3} dir="ltr" />
          )}
        </Field>
      </div>
      <Checkbox name="published" label={t.faq.publish} defaultChecked={item?.published ?? false} />
      <Status state={state} />
      <Submit label={item ? t.common.save : t.common.add} />
    </form>
  );
}

// ---------- settings ----------

export function SettingsForm({
  t,
  lang,
  settings,
}: {
  t: T;
  lang: Locale;
  settings: import('@masaqy/contracts').SiteSettings;
}) {
  const [state, action] = useActionState(saveSettingsAction, idle);
  const s = t.settings;
  return (
    <form action={action} className="space-y-4">
      <Hidden fields={{ lang }} />
      <div className="grid gap-3 md:grid-cols-3">
        <Field label={s.phone} hint={s.phoneHint}>
          {(p) => <Input {...p} name="phone" defaultValue={settings.phone} dir="ltr" />}
        </Field>
        <Field label={s.whatsapp} hint={s.phoneHint}>
          {(p) => <Input {...p} name="whatsapp" defaultValue={settings.whatsapp} dir="ltr" />}
        </Field>
        <Field label={s.email}>
          {(p) => (
            <Input {...p} name="email" type="email" defaultValue={settings.email} dir="ltr" />
          )}
        </Field>
        <Field label={`${s.address} · ${t.common.arabic}`}>
          {(p) => <Input {...p} name="addressAr" defaultValue={settings.address.ar} dir="rtl" />}
        </Field>
        <Field label={`${s.address} · ${t.common.english}`}>
          {(p) => <Input {...p} name="addressEn" defaultValue={settings.address.en} dir="ltr" />}
        </Field>
      </div>
      <fieldset className="min-w-0">
        <legend className="mb-2 font-semibold">{s.socials}</legend>
        <div className="grid gap-3 md:grid-cols-2">
          {(Object.keys(settings.socials) as (keyof typeof settings.socials)[]).map((k) => (
            <Field key={k} label={k}>
              {(p) => (
                <Input
                  {...p}
                  name={`social_${k}`}
                  defaultValue={settings.socials[k]}
                  dir="ltr"
                  placeholder="https://"
                />
              )}
            </Field>
          ))}
        </div>
      </fieldset>
      <Status state={state} />
      <Submit label={t.common.save} />
    </form>
  );
}

// ---------- media ----------

export function MediaUploadForm({ t, lang }: { t: T; lang: Locale }) {
  const [state, action] = useActionState(uploadMediaAction, idle);
  return (
    <form
      action={action}
      className="space-y-3"
      key={state.status === 'success' ? state.message : 'form'}
    >
      <Hidden fields={{ lang }} />
      <Field label={t.media.file} required>
        {(p) => (
          <input
            {...p}
            name="file"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="block w-full text-sm"
          />
        )}
      </Field>
      <div className="grid gap-3 md:grid-cols-2">
        <Field label={t.media.altAr} required>
          {(p) => <Input {...p} name="altAr" dir="rtl" />}
        </Field>
        <Field label={t.media.altEn}>{(p) => <Input {...p} name="altEn" dir="ltr" />}</Field>
      </div>
      <Status state={state} />
      <Submit label={t.media.upload} />
    </form>
  );
}

export function MediaDeleteForm({ t, lang, id }: { t: T; lang: Locale; id: string }) {
  const [state, action] = useActionState(deleteMediaAction, idle);
  return (
    <form action={action} className="space-y-2">
      <Hidden fields={{ lang, id }} />
      <Submit label={t.common.delete} intent="danger" />
      <Status state={state} />
    </form>
  );
}

// ---------- requests ----------

export function RequestUpdateForm({
  t,
  lang,
  kind,
  id,
  status,
  notes,
}: {
  t: T;
  lang: Locale;
  kind: 'partnerships' | 'messages';
  id: string;
  status: string;
  notes: string | null;
}) {
  const [state, action] = useActionState(updateRequestAction, idle);
  return (
    <form action={action} className="space-y-3">
      <Hidden fields={{ lang, kind, id }} />
      <Field label={t.requests.status}>
        {(p) => (
          <Select {...p} name="status" defaultValue={status}>
            {REQUEST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t.requests.statuses[s]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={t.requests.notes}>
        {(p) => (
          <Textarea {...p} name="notes" defaultValue={notes ?? ''} rows={4} maxLength={4000} />
        )}
      </Field>
      <Status state={state} />
      <Submit label={t.requests.update} />
    </form>
  );
}
