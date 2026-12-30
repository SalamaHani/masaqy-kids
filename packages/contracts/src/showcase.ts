import type { Localized } from './cms';

/**
 * Certificates and the projects gallery (Step 15, requirements §4.8 and §7.6).
 * Nothing about a child is public unless a parent consented, and an admin approved it.
 */

// ---------- certificates ----------

export interface CertificateView {
  id: string;
  childId: string;
  code: string;
  childName: string;
  courseName: Localized;
  programName: Localized;
  hours: number;
  completedAt: string;
  issuedAt: string;
  revoked: boolean;
}

/** What anyone with the code can see. The name is masked; a verifier may check a name they hold. */
export interface CertificateVerification {
  code: string;
  valid: boolean;
  maskedName: string;
  courseName: Localized;
  programName: Localized;
  hours: number;
  completedAt: string;
  /** present only when a name was given to check */
  nameMatches?: boolean;
}

/** "ليان عبدالله" → "ل••• ع•••••" */
export function maskName(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const chars = [...w];
      return chars[0] + '•'.repeat(Math.max(2, chars.length - 1));
    })
    .join(' ');
}

/** Certificate codes: MK- plus 8 characters without look-alikes (no 0/O, 1/I/L). */
export const CERTIFICATE_CODE = /^MK-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/;

// ---------- projects gallery ----------

export const PROJECT_CATEGORIES = [
  'ROBOTICS',
  'AI',
  'CODING',
  'ENGINEERING',
  'SCIENCE',
  'INVENTIONS',
  'CREATIVE',
] as const;
export type ProjectCategory = (typeof PROJECT_CATEGORIES)[number];

export const PROJECT_STATUSES = ['SUBMITTED', 'APPROVED', 'REJECTED', 'WITHDRAWN'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export const PROJECT_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const PROJECT_MAX_IMAGES = 4;
/** projects waiting for review at the same time, per child */
export const PROJECT_MAX_PENDING = 5;

export interface ProjectImageInfo {
  id: string;
  mime: string;
  size: number;
}

/** Why a project is (or would be) hidden from the public right now. */
export type ProjectHiddenReason =
  'NOT_APPROVED' | 'NO_WORK_CONSENT' | 'NO_IMAGE_CONSENT' | 'CONSENT_UNKNOWN';

/** The owner's / staff view. */
export interface ProjectView {
  id: string;
  childId: string;
  childName: string;
  category: ProjectCategory;
  title: string;
  description: string;
  showName: boolean;
  showsChild: boolean;
  status: ProjectStatus;
  reviewNote: string;
  createdAt: string;
  publishedAt: string | null;
  images: ProjectImageInfo[];
  /** live: is it on the public gallery right now, and if not, why */
  publiclyVisible: boolean;
  hiddenReason: ProjectHiddenReason | null;
  /** live: would the first name be shown */
  nameShown: boolean;
}

/** The public gallery card. The name appears only with showName and the PUBLISH_NAME consent. */
export interface PublicProject {
  id: string;
  category: ProjectCategory;
  title: string;
  description: string;
  childName: string | null;
  publishedAt: string;
  images: { id: string }[];
}
