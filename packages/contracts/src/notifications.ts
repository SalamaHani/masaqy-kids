/** In-app inbox (Step 17, ADR 0017). Texts are stored in both languages; the page picks one. */

export const NOTIFICATION_KINDS = [
  'PAYMENT',
  'ENROLLMENT',
  'CERTIFICATE',
  'PROJECT',
  'HOMEWORK',
  'ATTENDANCE',
  'REMINDER',
  'SUPPORT',
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export interface NotificationItem {
  id: string;
  kind: NotificationKind;
  title: { ar: string; en: string };
  body: { ar: string; en: string };
  /** a path inside the web app without the language prefix, e.g. "/parent/orders/…" */
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationPage {
  items: NotificationItem[];
  /** pass back as ?cursor= for the next (older) page; null at the end */
  nextCursor: string | null;
  unread: number;
}

/** identity → notifications: who a user is, for addressing a message (internal only). */
export interface UserContact {
  id: string;
  email: string;
  name: string;
  locale: 'ar' | 'en';
  /** false for disabled accounts: nothing is sent to them */
  active: boolean;
}

/** catalog-lms → notifications: a session starting soon and who to remind (internal only). */
export interface UpcomingSession {
  sessionId: string;
  startsAt: string;
  minutes: number;
  courseName: { ar: string; en: string };
  location: { ar: string; en: string };
  attendees: { enrollmentId: string; parentId: string; childName: string }[];
}
