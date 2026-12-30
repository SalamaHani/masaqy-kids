'use client';

import { useActionState, useState } from 'react';
import {
  DELIVERY_MODES,
  INTERESTS,
  LEVELS,
  type Course,
  type Localized,
  type PathwayStep,
  type Program,
} from '@masaqy/contracts';
import { Button, Checkbox, Field, Input, Select } from '@masaqy/ui';
import type { Dictionary, Locale } from '@/lib/i18n';
import type { AdminState } from './actions';
import { LocalizedInput, MediaPicker, Status, Submit, type MediaOption } from './admin-forms';
import { deleteCatalogAction, saveCourseAction, saveProgramAction } from './catalog-actions';

type T = Dictionary['admin'];
type C = Dictionary['catalog'];
const idle: AdminState = { status: 'idle' };
const empty: Localized = { ar: '', en: '' };

const num = (v: string, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** An editable list of bilingual one-liners (projects, units, objectives, skills). */
function LocalizedList({
  t,
  label,
  items,
  onChange,
  max,
}: {
  t: T;
  label: string;
  items: Localized[];
  onChange: (v: Localized[]) => void;
  max: number;
}) {
  return (
    <fieldset className="min-w-0 space-y-2 rounded-xl border border-line p-3">
      <legend className="px-1 text-sm font-semibold">{label}</legend>
      {items.map((item, i) => (
        <div key={i} className="grid items-end gap-2 md:grid-cols-[1fr_1fr_auto]">
          <Field label={`${i + 1} · ${t.common.arabic}`}>
            {(p) => (
              <Input
                {...p}
                dir="rtl"
                value={item.ar}
                onChange={(e) =>
                  onChange(items.map((x, j) => (j === i ? { ...x, ar: e.target.value } : x)))
                }
              />
            )}
          </Field>
          <Field label={t.common.english}>
            {(p) => (
              <Input
                {...p}
                dir="ltr"
                value={item.en}
                onChange={(e) =>
                  onChange(items.map((x, j) => (j === i ? { ...x, en: e.target.value } : x)))
                }
              />
            )}
          </Field>
          <Button
            type="button"
            size="sm"
            intent="ghost"
            onClick={() => onChange(items.filter((_, j) => j !== i))}
          >
            {t.catalog.remove}
          </Button>
        </div>
      ))}
      <Button
        type="button"
        size="sm"
        intent="soft"
        disabled={items.length >= max}
        onClick={() => onChange([...items, { ...empty }])}
      >
        {t.catalog.addItem}
      </Button>
    </fieldset>
  );
}

function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  hint,
}: {
  label: string;
  value: number | '';
  onChange: (v: string) => void;
  min?: number;
  max?: number;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(p) => (
        <Input
          {...p}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </Field>
  );
}

function Common({
  t,
  c,
  slug,
  setSlug,
  level,
  setLevel,
  ageMin,
  ageMax,
  setAge,
}: {
  t: T;
  c: C;
  slug: string;
  setSlug: (v: string) => void;
  level: string;
  setLevel: (v: string) => void;
  ageMin: number;
  ageMax: number;
  setAge: (min: number, max: number) => void;
}) {
  const a = t.catalog;
  return (
    <div className="grid gap-3 md:grid-cols-4">
      <div className="md:col-span-2">
        <Field label={a.slug} hint={a.slugHint} required>
          {(p) => (
            <Input
              {...p}
              dir="ltr"
              value={slug}
              onChange={(e) => setSlug(e.target.value.toLowerCase())}
            />
          )}
        </Field>
      </div>
      <NumberField
        label={a.ageMin}
        value={ageMin}
        min={3}
        max={18}
        onChange={(v) => setAge(num(v, ageMin), ageMax)}
      />
      <NumberField
        label={a.ageMax}
        value={ageMax}
        min={3}
        max={18}
        onChange={(v) => setAge(ageMin, num(v, ageMax))}
      />
      <Field label={a.level}>
        {(p) => (
          <Select {...p} value={level} onChange={(e) => setLevel(e.target.value)}>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {c.levels[l]}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </div>
  );
}

function Flags({
  t,
  featured,
  published,
  position,
  set,
}: {
  t: T;
  featured: boolean;
  published: boolean;
  position: number;
  set: (k: 'featured' | 'published' | 'position', v: boolean | number) => void;
}) {
  const a = t.catalog;
  return (
    <div className="flex flex-wrap items-end gap-6">
      <Checkbox
        label={a.published}
        checked={published}
        onChange={(e) => set('published', e.target.checked)}
      />
      <Checkbox
        label={a.featured}
        checked={featured}
        onChange={(e) => set('featured', e.target.checked)}
      />
      <div className="w-32">
        <NumberField
          label={a.position}
          value={position}
          min={0}
          onChange={(v) => set('position', num(v, 0))}
        />
      </div>
    </div>
  );
}

// ---------- program ----------

export function ProgramForm({
  t,
  c,
  lang,
  program,
  media,
}: {
  t: T;
  c: C;
  lang: Locale;
  program?: Program;
  media: MediaOption[];
}) {
  const [state, action] = useActionState(saveProgramAction, idle);
  const a = t.catalog;
  const [v, setV] = useState({
    slug: program?.slug ?? '',
    field: program?.field ?? 'AI',
    level: program?.level ?? 'ALL_LEVELS',
    ageMin: program?.ageMin ?? 6,
    ageMax: program?.ageMax ?? 16,
    name: program?.name ?? { ...empty },
    summary: program?.summary ?? { ...empty },
    description: program?.description ?? { ...empty },
    pathway: (program?.pathway ?? []) as PathwayStep[],
    projects: program?.projects ?? [],
    modules: program?.modules ?? [],
    tools: (program?.tools ?? []).join(', '),
    method: program?.method ?? { ...empty },
    requirements: program?.requirements ?? { ...empty },
    totalHours: program?.totalHours ?? ('' as number | ''),
    imageId: program?.imageId ?? undefined,
    featured: program?.featured ?? false,
    published: program?.published ?? false,
    position: (program as (Program & { position?: number }) | undefined)?.position ?? 0,
  });
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) =>
    setV((s) => ({ ...s, [k]: value }));

  const payload = {
    ...v,
    tools: v.tools
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    totalHours: v.totalHours === '' ? null : Number(v.totalHours),
    imageId: v.imageId ?? null,
  };

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lang" value={lang} />
      {program ? <input type="hidden" name="id" value={program.id} /> : null}
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      <Common
        t={t}
        c={c}
        slug={v.slug}
        setSlug={(s) => set('slug', s)}
        level={v.level}
        setLevel={(l) => set('level', l as typeof v.level)}
        ageMin={v.ageMin}
        ageMax={v.ageMax}
        setAge={(min, max) => setV((s) => ({ ...s, ageMin: min, ageMax: max }))}
      />
      <Field label={a.field}>
        {(p) => (
          <Select
            {...p}
            value={v.field}
            onChange={(e) => set('field', e.target.value as typeof v.field)}
          >
            {INTERESTS.map((f) => (
              <option key={f} value={f}>
                {c.fields[f]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <LocalizedInput t={t} label={a.name} value={v.name} onChange={(x) => set('name', x)} />
      <LocalizedInput
        t={t}
        label={a.summary}
        value={v.summary}
        onChange={(x) => set('summary', x)}
        multiline
      />
      <LocalizedInput
        t={t}
        label={a.description}
        hint={t.pages.fields.bodyHint}
        value={v.description}
        onChange={(x) => set('description', x)}
        multiline
      />

      <fieldset className="min-w-0 space-y-3 rounded-xl border border-line p-3">
        <legend className="px-1 text-sm font-semibold">{a.pathway}</legend>
        {v.pathway.map((step, i) => {
          const update = (patch: Partial<PathwayStep>) =>
            set(
              'pathway',
              v.pathway.map((x, j) => (j === i ? { ...x, ...patch } : x)),
            );
          return (
            <div key={i} className="space-y-2 rounded-xl bg-paper p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold">
                  {a.step.replace('{n}', String(i + 1))}
                </span>
                <Button
                  type="button"
                  size="sm"
                  intent="ghost"
                  onClick={() =>
                    set(
                      'pathway',
                      v.pathway.filter((_, j) => j !== i),
                    )
                  }
                >
                  {a.remove}
                </Button>
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                <NumberField
                  label={a.ageMin}
                  value={step.ageMin ?? ''}
                  min={3}
                  max={18}
                  onChange={(x) => update({ ageMin: x === '' ? undefined : num(x, 6) })}
                />
                <NumberField
                  label={a.ageMax}
                  value={step.ageMax ?? ''}
                  min={3}
                  max={18}
                  onChange={(x) => update({ ageMax: x === '' ? undefined : num(x, 16) })}
                />
              </div>
              <LocalizedInput
                t={t}
                label={a.name}
                value={step.title}
                onChange={(title) => update({ title })}
              />
              <LocalizedInput
                t={t}
                label={a.description}
                value={step.body}
                onChange={(body) => update({ body })}
                multiline
              />
            </div>
          );
        })}
        <Button
          type="button"
          size="sm"
          intent="soft"
          disabled={v.pathway.length >= 8}
          onClick={() =>
            set('pathway', [...v.pathway, { title: { ...empty }, body: { ...empty } }])
          }
        >
          {a.addStep}
        </Button>
      </fieldset>

      <LocalizedList
        t={t}
        label={a.projects}
        items={v.projects}
        onChange={(x) => set('projects', x)}
        max={12}
      />
      <LocalizedList
        t={t}
        label={a.modules}
        items={v.modules}
        onChange={(x) => set('modules', x)}
        max={30}
      />
      <Field label={a.tools}>
        {(p) => (
          <Input {...p} dir="ltr" value={v.tools} onChange={(e) => set('tools', e.target.value)} />
        )}
      </Field>
      <LocalizedInput
        t={t}
        label={a.method}
        value={v.method}
        onChange={(x) => set('method', x)}
        multiline
      />
      <LocalizedInput
        t={t}
        label={a.requirements}
        value={v.requirements}
        onChange={(x) => set('requirements', x)}
        multiline
      />
      <div className="grid gap-3 md:grid-cols-2">
        <NumberField
          label={a.totalHours}
          value={v.totalHours}
          min={1}
          onChange={(x) => set('totalHours', x === '' ? '' : num(x, 0))}
        />
        <MediaPicker t={t} value={v.imageId} onChange={(id) => set('imageId', id)} media={media} />
      </div>
      <Flags
        t={t}
        featured={v.featured}
        published={v.published}
        position={v.position}
        set={(k, val) => set(k, val as never)}
      />
      <Status state={state} />
      <Submit label={t.common.save} />
    </form>
  );
}

// ---------- course ----------

export function CourseForm({
  t,
  c,
  lang,
  course,
  programs,
  media,
}: {
  t: T;
  c: C;
  lang: Locale;
  course?: Course;
  programs: { id: string; label: string }[];
  media: MediaOption[];
}) {
  const [state, action] = useActionState(saveCourseAction, idle);
  const a = t.catalog;
  const [v, setV] = useState({
    slug: course?.slug ?? '',
    programId: course?.program.id ?? programs[0]?.id ?? '',
    level: course?.level ?? 'BEGINNER',
    ageMin: course?.ageMin ?? 7,
    ageMax: course?.ageMax ?? 9,
    name: course?.name ?? { ...empty },
    summary: course?.summary ?? { ...empty },
    description: course?.description ?? { ...empty },
    objectives: course?.objectives ?? [],
    skills: course?.skills ?? [],
    prerequisites: course?.prerequisites ?? { ...empty },
    sessionsCount: course?.sessionsCount ?? 8,
    sessionMinutes: course?.sessionMinutes ?? 90,
    durationWeeks: course?.durationWeeks ?? 4,
    deliveryMode: course?.deliveryMode ?? 'IN_PERSON',
    price: course ? (course.priceHalalas / 100).toString() : '',
    cancellationPolicy: course?.cancellationPolicy ?? { ...empty },
    imageId: course?.imageId ?? undefined,
    featured: course?.featured ?? false,
    published: course?.published ?? false,
    position: (course as (Course & { position?: number }) | undefined)?.position ?? 0,
  });
  const set = <K extends keyof typeof v>(k: K, value: (typeof v)[K]) =>
    setV((s) => ({ ...s, [k]: value }));

  const { price, ...rest } = v;
  // SAR typed by people → integer halalas; "450.5" → 45050
  const priceHalalas = Math.round(Number(price.replace(',', '.')) * 100);
  const payload = {
    ...rest,
    priceHalalas: Number.isFinite(priceHalalas) ? priceHalalas : -1,
    imageId: v.imageId ?? null,
  };

  return (
    <form action={action} className="space-y-5">
      <input type="hidden" name="lang" value={lang} />
      {course ? <input type="hidden" name="id" value={course.id} /> : null}
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      <Field label={a.program} required>
        {(p) => (
          <Select {...p} value={v.programId} onChange={(e) => set('programId', e.target.value)}>
            {programs.map((pr) => (
              <option key={pr.id} value={pr.id}>
                {pr.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Common
        t={t}
        c={c}
        slug={v.slug}
        setSlug={(s) => set('slug', s)}
        level={v.level}
        setLevel={(l) => set('level', l as typeof v.level)}
        ageMin={v.ageMin}
        ageMax={v.ageMax}
        setAge={(min, max) => setV((s) => ({ ...s, ageMin: min, ageMax: max }))}
      />
      <LocalizedInput t={t} label={a.name} value={v.name} onChange={(x) => set('name', x)} />
      <LocalizedInput
        t={t}
        label={a.summary}
        value={v.summary}
        onChange={(x) => set('summary', x)}
        multiline
      />
      <LocalizedInput
        t={t}
        label={a.description}
        hint={t.pages.fields.bodyHint}
        value={v.description}
        onChange={(x) => set('description', x)}
        multiline
      />
      <div className="grid gap-3 md:grid-cols-4">
        <NumberField
          label={a.sessionsCount}
          value={v.sessionsCount}
          min={1}
          onChange={(x) => set('sessionsCount', num(x, 1))}
        />
        <NumberField
          label={a.sessionMinutes}
          value={v.sessionMinutes}
          min={15}
          onChange={(x) => set('sessionMinutes', num(x, 60))}
        />
        <NumberField
          label={a.durationWeeks}
          value={v.durationWeeks}
          min={1}
          onChange={(x) => set('durationWeeks', num(x, 1))}
        />
        <Field label={a.deliveryMode}>
          {(p) => (
            <Select
              {...p}
              value={v.deliveryMode}
              onChange={(e) => set('deliveryMode', e.target.value as typeof v.deliveryMode)}
            >
              {DELIVERY_MODES.map((m) => (
                <option key={m} value={m}>
                  {c.modes[m]}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <Field label={a.price} hint={a.priceHint} required>
        {(p) => (
          <Input
            {...p}
            dir="ltr"
            inputMode="decimal"
            value={v.price}
            onChange={(e) => set('price', e.target.value)}
          />
        )}
      </Field>
      <LocalizedList
        t={t}
        label={a.objectives}
        items={v.objectives}
        onChange={(x) => set('objectives', x)}
        max={20}
      />
      <LocalizedList
        t={t}
        label={a.skills}
        items={v.skills}
        onChange={(x) => set('skills', x)}
        max={20}
      />
      <LocalizedInput
        t={t}
        label={a.prerequisites}
        value={v.prerequisites}
        onChange={(x) => set('prerequisites', x)}
        multiline
      />
      <LocalizedInput
        t={t}
        label={a.cancellation}
        value={v.cancellationPolicy}
        onChange={(x) => set('cancellationPolicy', x)}
        multiline
      />
      <MediaPicker t={t} value={v.imageId} onChange={(id) => set('imageId', id)} media={media} />
      <Flags
        t={t}
        featured={v.featured}
        published={v.published}
        position={v.position}
        set={(k, val) => set(k, val as never)}
      />
      <Status state={state} />
      <Submit label={t.common.save} />
    </form>
  );
}

export function DeleteCatalogForm({
  t,
  lang,
  kind,
  id,
  label,
}: {
  t: T;
  lang: Locale;
  kind: 'programs' | 'courses';
  id: string;
  label: string;
}) {
  const [state, action] = useActionState(deleteCatalogAction, idle);
  return (
    <details className="rounded-card border border-line bg-white p-4">
      <summary className="cursor-pointer font-medium text-danger">{label}</summary>
      <form action={action} className="mt-3 space-y-2">
        <input type="hidden" name="lang" value={lang} />
        <input type="hidden" name="kind" value={kind} />
        <input type="hidden" name="id" value={id} />
        <Submit label={t.pages.confirmDelete} intent="danger" />
        <Status state={state} />
      </form>
    </details>
  );
}
