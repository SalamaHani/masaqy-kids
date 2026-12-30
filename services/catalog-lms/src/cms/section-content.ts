import type { SectionContent, SectionType } from '@masaqy/contracts';
import { z } from 'zod';

/**
 * The only accepted shape of each section type. Content is stored as JSON, so this is
 * what keeps it clean: unknown keys are rejected, lengths are capped, links are checked.
 */

const text = (max: number) => z.string().trim().max(max);
/** Arabic is required (Arabic-first site); English may stay empty and falls back to Arabic. */
const localized = (max: number, required = true) =>
  z
    .object({
      ar: required ? text(max).min(1, 'Arabic text is required') : text(max),
      en: text(max),
    })
    .strict();

// internal paths (/programs, /contact#form) or https links; never javascript:, data: or http:
const href = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) =>
      // "//host" is a link to another site (protocol-relative), not an internal path
      (/^\/[A-Za-z0-9\-_/#?=&.%]*$/.test(v) && !v.startsWith('//') && !v.includes('\\')) ||
      /^https:\/\/[^\s"'<>\\]+$/.test(v),
    'link must be an internal path like /programs or an https:// address',
  );

const link = z.object({ label: localized(40), href }).strict();
const mediaId = z.string().uuid();

export const sectionSchemas = {
  HERO: z
    .object({
      heading: localized(120),
      body: localized(400),
      primary: link.optional(),
      secondary: link.optional(),
      mediaId: mediaId.optional(),
    })
    .strict(),
  TEXT: z.object({ heading: localized(120, false), body: localized(20_000) }).strict(),
  CARDS: z
    .object({
      heading: localized(120),
      intro: localized(400, false).optional(),
      items: z
        .array(
          z
            .object({
              title: localized(80),
              body: localized(500, false),
              mediaId: mediaId.optional(),
            })
            .strict(),
        )
        .max(24),
    })
    .strict(),
  CTA: z.object({ heading: localized(120), body: localized(400, false), link }).strict(),
} satisfies Record<SectionType, z.ZodTypeAny>;

export function parseSectionContent(type: SectionType, content: unknown) {
  return sectionSchemas[type].safeParse(content);
}

/** Every media id a section points to (to check they exist, and to block deleting used images). */
export function mediaIdsOf(content: SectionContent): string[] {
  const ids: string[] = [];
  const c = content as unknown as Record<string, unknown>;
  if (typeof c.mediaId === 'string') ids.push(c.mediaId);
  if (Array.isArray(c.items)) {
    for (const item of c.items as Array<{ mediaId?: string }>)
      if (item.mediaId) ids.push(item.mediaId);
  }
  return ids;
}

const empty = { ar: '', en: '' };
const placeholder = { ar: 'عنوان جديد', en: 'New heading' };

/** Starting content when an admin adds a section. */
export function emptyContent(type: SectionType): SectionContent {
  switch (type) {
    case 'HERO':
      return { heading: placeholder, body: empty };
    case 'TEXT':
      return { heading: placeholder, body: { ar: 'نص جديد', en: '' } };
    case 'CARDS':
      return { heading: placeholder, items: [] };
    case 'CTA':
      return {
        heading: placeholder,
        body: empty,
        link: { label: { ar: 'اعرف المزيد', en: 'Learn more' }, href: '/' },
      };
  }
}
