/** Website content (CMS) shapes shared by the catalog-lms service and the web app. */

/** Every text field the admin edits exists in both languages. */
export interface Localized {
  ar: string;
  en: string;
}

/** Pages are tied to site routes, so the set is fixed; their sections are fully editable. */
export const PAGE_KEYS = [
  'home',
  'about',
  'schools',
  'smart-center',
  'contact',
  'privacy',
  'terms',
] as const;
export type PageKey = (typeof PAGE_KEYS)[number];

export const SECTION_TYPES = ['HERO', 'TEXT', 'CARDS', 'CTA'] as const;
export type SectionType = (typeof SECTION_TYPES)[number];

export interface CmsLink {
  label: Localized;
  /** an internal path such as /programs (the locale prefix is added by the site) */
  href: string;
}

export interface HeroContent {
  heading: Localized;
  body: Localized;
  primary?: CmsLink;
  secondary?: CmsLink;
  /** media library id of the hero image */
  mediaId?: string;
}

export interface TextContent {
  heading: Localized;
  /** plain text; blank lines separate paragraphs, lines starting with "- " are list items */
  body: Localized;
}

export interface CardItem {
  title: Localized;
  body: Localized;
  mediaId?: string;
}

export interface CardsContent {
  heading: Localized;
  intro?: Localized;
  items: CardItem[];
}

export interface CtaContent {
  heading: Localized;
  body: Localized;
  link: CmsLink;
}

export type SectionContent = HeroContent | TextContent | CardsContent | CtaContent;

export interface CmsSection {
  id: string;
  key: string;
  type: SectionType;
  position: number;
  visible: boolean;
  content: SectionContent;
}

export interface CmsPage {
  key: PageKey;
  title: Localized;
  description: Localized;
  published: boolean;
  sections: CmsSection[];
  updatedAt: string;
  /** public pages only: size and alt text of every image used on the page */
  media?: Record<string, { width: number | null; height: number | null; alt: Localized }>;
}

export const FAQ_CATEGORIES = [
  'GENERAL',
  'REGISTRATION',
  'COURSES',
  'PROGRESS',
  'CERTIFICATES',
  'PARTNERSHIPS',
  'CONTACT',
] as const;
export type FaqCategory = (typeof FAQ_CATEGORIES)[number];

export interface FaqItem {
  id: string;
  category: FaqCategory;
  question: Localized;
  answer: Localized;
  position: number;
  published: boolean;
}

export interface SiteSettings {
  phone: string;
  email: string;
  whatsapp: string;
  address: Localized;
  socials: {
    instagram: string;
    x: string;
    tiktok: string;
    snapchat: string;
    youtube: string;
    linkedin: string;
  };
}

// ---------- forms ----------

export const INSTITUTION_TYPES = ['SCHOOL', 'NURSERY', 'TRAINING_CENTER', 'OTHER'] as const;
export type InstitutionType = (typeof INSTITUTION_TYPES)[number];

export const CONTACT_TOPICS = [
  'GENERAL',
  'REGISTRATION',
  'PAYMENT',
  'TECHNICAL',
  'PARTNERSHIP',
  'OTHER',
] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

export const REQUEST_STATUSES = ['NEW', 'IN_PROGRESS', 'CLOSED'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** Uploads accepted by the media library. SVG is excluded on purpose (it can carry scripts). */
export const MEDIA_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const;
export const MEDIA_MAX_BYTES = 5 * 1024 * 1024;
