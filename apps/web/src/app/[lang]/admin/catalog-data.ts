import 'server-only';
import type { CourseCard, Localized, ProgramCard } from '@masaqy/contracts';
import { tr } from '@/lib/cms';
import type { Locale } from '@/lib/i18n';
import { asStaff } from '@/lib/session';
import type { MediaOption } from './admin-forms';

export type AdminProgramRow = ProgramCard & { published: boolean; courseCount: number };
export type AdminCourseRow = CourseCard & { published: boolean };

export async function mediaOptions(lang: Locale): Promise<MediaOption[]> {
  const res = await asStaff<{ items: { id: string; alt: Localized }[] }>(
    '/admin/cms/media?take=100',
  );
  return res.ok ? res.data.items.map((m) => ({ id: m.id, label: tr(m.alt, lang) || m.id })) : [];
}

export async function programOptions(lang: Locale) {
  const res = await asStaff<AdminProgramRow[]>('/admin/catalog/programs');
  return res.ok ? res.data.map((p) => ({ id: p.id, label: tr(p.name, lang) })) : [];
}

/** Active trainers, from identity (the admin needs users.read). */
export async function trainerOptions() {
  const res = await asStaff<{ items: { id: string; name: string; email: string }[] }>(
    '/admin/users?role=TRAINER&status=ACTIVE&take=100',
  );
  return res.ok ? res.data.items.map((u) => ({ id: u.id, label: `${u.name} (${u.email})` })) : [];
}

export async function courseOptions(lang: Locale) {
  const res =
    await asStaff<(AdminCourseRow & { sessionMinutes: number })[]>('/admin/catalog/courses');
  return res.ok
    ? res.data.map((c) => ({
        id: c.id,
        label: `${tr(c.name, lang)} · ${tr(c.program.name, lang)}`,
        sessionsCount: c.sessionsCount,
        sessionMinutes: c.sessionMinutes,
      }))
    : [];
}
