/** Shared vocabulary for child profiles: the identity service validates with it, the web app renders it. */

export const AVATARS = [
  'rocket',
  'robot',
  'cat',
  'panda',
  'fish',
  'rabbit',
  'star',
  'planet',
] as const;
export type Avatar = (typeof AVATARS)[number];

/** The 9 pictures a child picks from for a picture PIN. */
export const PIN_PICTURES = [
  'cat',
  'dog',
  'fish',
  'bird',
  'rocket',
  'star',
  'sun',
  'moon',
  'tree',
] as const;
export type PinPicture = (typeof PIN_PICTURES)[number];
export const PIN_LENGTH = 4;

/** The academy's learning fields (requirements §4.1). */
export const INTERESTS = [
  'AI',
  'ROBOTICS',
  'CODING',
  'ENGINEERING',
  'SCIENCE',
  'GAMES',
  'ENTREPRENEURSHIP',
  'FUTURE_TECH',
] as const;
export type Interest = (typeof INTERESTS)[number];

export const SCHOOL_GRADES = [
  'KG1',
  'KG2',
  'KG3',
  'G1',
  'G2',
  'G3',
  'G4',
  'G5',
  'G6',
  'G7',
  'G8',
  'G9',
  'G10',
  'G11',
  'G12',
] as const;
export type SchoolGrade = (typeof SCHOOL_GRADES)[number];

export const CONSENT_TYPES = [
  'PUBLISH_NAME',
  'PUBLISH_IMAGE',
  'PUBLISH_VOICE',
  'PUBLISH_WORK',
] as const;
export type ConsentType = (typeof CONSENT_TYPES)[number];

/** Age groups used across programs, courses and activities (requirements §4.1). */
export const AGE_GROUPS = ['4-6', '7-9', '10-12', '13-16'] as const;
export type AgeGroup = (typeof AGE_GROUPS)[number];

export const MIN_CHILD_AGE = 4;
export const MAX_CHILD_AGE = 16;
export const MAX_CHILDREN_PER_PARENT = 10;

/** Age this calendar year. Only the birth year is stored, so this is an approximation by design. */
export function ageFromBirthYear(birthYear: number, now = new Date()): number {
  return now.getFullYear() - birthYear;
}

export function ageGroupOf(birthYear: number, now = new Date()): AgeGroup | null {
  const age = ageFromBirthYear(birthYear, now);
  if (age < MIN_CHILD_AGE || age > MAX_CHILD_AGE) return null;
  if (age <= 6) return '4-6';
  if (age <= 9) return '7-9';
  if (age <= 12) return '10-12';
  return '13-16';
}

/** What identity tells other services about a child (internal API, Step 15). */
export interface ChildLookup {
  id: string;
  parentId: string;
  displayName: string;
  /** for age checks when enrolling (only the year is ever stored) */
  birthYear: number;
  /** the parent's chosen certificate name, or the display name */
  certificateName: string;
  consents: Record<ConsentType, boolean>;
}
