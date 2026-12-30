import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { BookOpen, CalendarCheck, ClipboardList, Pencil, Play, Trash2 } from 'lucide-react';
import { Badge, Button, Capsule, Card, Field, Input, Progress, Select } from '@masaqy/ui';
import { BrandHeader } from '@/components/brand-header';
import { getDictionary, isLocale, type Dictionary } from '@/lib/i18n';

export const metadata: Metadata = {
  title: 'Design guide',
  robots: { index: false, follow: false }, // internal page
};

const swatches = [
  { key: 'plum', hex: '#7E2A86', bg: 'bg-plum-600', fg: 'text-white' },
  { key: 'blue', hex: '#2384C6', bg: 'bg-blue-500', fg: 'text-white' },
  { key: 'sky', hex: '#9AD2F2', bg: 'bg-sky-300', fg: 'text-ink' },
  { key: 'sun', hex: '#FFC845', bg: 'bg-sun-400', fg: 'text-ink' },
  { key: 'ink', hex: '#241A33', bg: 'bg-ink', fg: 'text-white' },
  { key: 'paper', hex: '#FBFAFE', bg: 'bg-paper border border-line', fg: 'text-ink' },
] as const;

export default async function StyleguidePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  if (!isLocale(lang)) notFound();
  const t = await getDictionary(lang);
  const s = t.styleguide;

  return (
    <>
      <BrandHeader lang={lang} t={t} />
      <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
        <section className="relative overflow-hidden rounded-card bg-plum-600 px-6 py-12 text-white sm:px-12">
          <h1 className="text-4xl font-bold sm:text-5xl">{s.title}</h1>
          <p className="relative mt-4 max-w-[52ch] text-lg text-plum-50">{s.intro}</p>
          <Capsule className="absolute -bottom-10 end-[-2rem] w-72 opacity-90 max-md:hidden" />
        </section>

        {/* Colors */}
        <section aria-labelledby="colors" className="mt-16">
          <h2 id="colors" className="text-3xl font-bold text-plum-700">
            {s.colors}
          </h2>
          <ul className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {swatches.map((c) => (
              <li key={c.key}>
                <div className={`flex h-24 items-end rounded-2xl p-3 ${c.bg} ${c.fg}`}>
                  <span dir="ltr" className="font-medium">
                    {c.hex}
                  </span>
                </div>
                <p className="mt-2 font-semibold">{s.colorNames[c.key]}</p>
                <p className="text-sm text-ink-muted">
                  {s.colorNames[`${c.key}Use` as keyof Dictionary['styleguide']['colorNames']]}
                </p>
              </li>
            ))}
          </ul>
        </section>

        {/* Type */}
        <section aria-labelledby="type" className="mt-16 grid gap-10 md:grid-cols-[1fr_2fr]">
          <div>
            <h2 id="type" className="text-3xl font-bold text-plum-700">
              {s.type}
            </h2>
            <p className="mt-4 text-ink-soft">{s.typeReadex}</p>
            <p className="mt-2 text-ink-soft">{s.typeBaloo}</p>
          </div>
          <div className="space-y-6 border-s-4 border-plum-100 ps-6">
            <p className="text-5xl leading-tight font-bold text-ink">{s.sampleDisplay}</p>
            <p className="text-3xl font-semibold text-plum-700">{s.sampleH2}</p>
            <p className="max-w-[62ch] text-lg text-ink-soft">{s.sampleBody}</p>
            <p className="font-play text-4xl font-bold text-blue-600">{s.sampleKids}</p>
          </div>
        </section>

        {/* Surfaces */}
        <section aria-labelledby="surfaces" className="mt-16">
          <h2 id="surfaces" className="text-3xl font-bold text-plum-700">
            {s.surfaces}
          </h2>
          <p className="mt-3 max-w-[65ch] text-ink-soft">{s.surfacesIntro}</p>

          <div className="mt-8 grid gap-8 lg:grid-cols-2">
            <SitePanel s={s} />
            <ParentPanel s={s} />
            <KidsPanel s={s} />
            <StaffPanel s={s} />
          </div>
        </section>
      </main>
    </>
  );
}

type S = Dictionary['styleguide'];

function PanelTitle({ children }: { children: string }) {
  return <h3 className="mb-5 text-sm font-semibold text-ink-muted">{children}</h3>;
}

function SitePanel({ s }: { s: S }) {
  return (
    <div data-surface="site" className="rounded-card border border-line bg-white p-6">
      <PanelTitle>{s.surface.site}</PanelTitle>
      <div className="flex flex-wrap gap-2">
        <Badge>{s.demo.badgeRobotics}</Badge>
        <Badge tone="blue">{s.demo.badgeAi}</Badge>
        <Badge tone="sky">{s.demo.badgeAge}</Badge>
      </div>
      <p className="mt-4 text-2xl font-bold">{s.demo.courseTitle}</p>
      <p className="text-ink-muted">{s.demo.courseMeta}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button>{s.demo.primary}</Button>
        <Button intent="outline">{s.demo.secondary}</Button>
      </div>
    </div>
  );
}

function ParentPanel({ s }: { s: S }) {
  return (
    <div data-surface="parent" className="rounded-card border border-line bg-white p-6">
      <PanelTitle>{s.surface.parent}</PanelTitle>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={s.demo.emailLabel} error={s.demo.emailError} required>
          {(p) => <Input type="email" defaultValue="sara@" dir="ltr" {...p} />}
        </Field>
        <Field label={s.demo.ageLabel} hint={s.demo.emailHint}>
          {(p) => (
            <Select defaultValue="2" {...p}>
              <option value="1">{s.demo.age1}</option>
              <option value="2">{s.demo.age2}</option>
              <option value="3">{s.demo.age3}</option>
              <option value="4">{s.demo.age4}</option>
            </Select>
          )}
        </Field>
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        <Badge tone="success">{s.demo.badgePaid}</Badge>
        <Badge tone="warning">{s.demo.badgePending}</Badge>
        <Badge tone="danger">{s.demo.badgeFailed}</Badge>
      </div>
      <div className="mt-5">
        <div className="mb-2 flex justify-between text-sm">
          <span>{s.demo.progressLabel}</span>
          <span>60%</span>
        </div>
        <Progress value={60} label={s.demo.progressLabel} />
      </div>
    </div>
  );
}

function KidsPanel({ s }: { s: S }) {
  return (
    <div data-surface="kids" className="rounded-card bg-sky-200 p-6">
      <PanelTitle>{s.surface.kids}</PanelTitle>
      <p className="font-play text-3xl font-bold text-plum-700">{s.sampleKids}</p>
      <Card tone="play" className="mt-5">
        <p className="font-semibold">{s.demo.kidsProgress}</p>
        <Progress value={60} label={s.demo.progressLabel} variant="play" className="mt-3" />
      </Card>
      <div className="mt-5 grid grid-cols-2 gap-4">
        <Button intent="action" size="lg" className="h-control">
          <Play aria-hidden="true" />
          {s.demo.kidsPlay}
        </Button>
        <Button intent="soft" size="lg" className="h-control">
          <BookOpen aria-hidden="true" />
          {s.demo.kidsLesson}
        </Button>
      </div>
    </div>
  );
}

function StaffPanel({ s }: { s: S }) {
  return (
    <div data-surface="staff" className="rounded-card border border-line bg-white p-6">
      <PanelTitle>{s.surface.staff}</PanelTitle>
      <p className="font-semibold">{s.demo.staffCohort}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button size="sm">
          <CalendarCheck aria-hidden="true" />
          {s.demo.staffMark}
        </Button>
        <Button size="sm" intent="outline">
          <ClipboardList aria-hidden="true" />
          {s.demo.staffReview}
        </Button>
        <Button size="sm" intent="ghost">
          <Pencil aria-hidden="true" />
          {s.demo.outline}
        </Button>
        <Button size="sm" intent="danger">
          <Trash2 aria-hidden="true" />
          {s.demo.danger}
        </Button>
      </div>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <Field label={s.demo.emailLabel}>
          {(p) => <Input type="email" placeholder="trainer@masaqy.com" dir="ltr" {...p} />}
        </Field>
        <Field label={s.demo.ageLabel}>
          {(p) => (
            <Select {...p}>
              <option>{s.demo.age3}</option>
            </Select>
          )}
        </Field>
      </div>
    </div>
  );
}
