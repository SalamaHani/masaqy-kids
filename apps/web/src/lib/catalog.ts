import 'server-only';
import type { Course, CourseCard, Program, ProgramCard } from '@masaqy/contracts';
import type { Locale } from './i18n';
import { isPublicApiOffline } from './public-api-mode';

const GATEWAY_URL = process.env.GATEWAY_URL ?? 'http://localhost:4000';

/** Cache tag for catalog data; admin saves expire it with updateTag(CATALOG_TAG). */
export const CATALOG_TAG = 'catalog';

async function get<T>(path: string): Promise<T | null> {
  if (isPublicApiOffline) return null;
  try {
    const res = await fetch(`${GATEWAY_URL}/api/v1${path}`, {
      next: { revalidate: 60, tags: [CATALOG_TAG] },
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

export type CatalogFilters = Partial<
  Record<'q' | 'field' | 'age' | 'level' | 'mode' | 'availability' | 'sort' | 'program', string>
>;

function qs(filters: CatalogFilters, lang: Locale): string {
  const params = new URLSearchParams({ lang });
  for (const [k, v] of Object.entries(filters)) if (v) params.set(k, v.slice(0, 80));
  return params.toString();
}

export const getPrograms = (filters: CatalogFilters, lang: Locale) =>
  get<ProgramCard[]>(`/catalog/programs?${qs(filters, lang)}`);
export const getProgram = (slug: string) =>
  get<Program>(`/catalog/programs/${encodeURIComponent(slug)}`);
export const getCourses = (filters: CatalogFilters, lang: Locale) =>
  get<CourseCard[]>(`/catalog/courses?${qs(filters, lang)}`);
export const getCourse = (slug: string) =>
  get<Course>(`/catalog/courses/${encodeURIComponent(slug)}`);

/** Reads only the filter keys we know from a page's search params. */
export function filtersFrom(sp: Record<string, string | string[] | undefined>): CatalogFilters {
  const one = (k: string) => {
    const v = sp[k];
    return typeof v === 'string' && v.length <= 80 ? v : undefined;
  };
  return {
    q: one('q'),
    field: one('field'),
    age: one('age'),
    level: one('level'),
    mode: one('mode'),
    availability: one('availability'),
    sort: one('sort'),
  };
}
