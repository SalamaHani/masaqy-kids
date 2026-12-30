import { ACADEMY_TIME_ZONE, ACADEMY_UTC_OFFSET } from '@masaqy/contracts';
import type { Locale } from './i18n';

/** Dates are always shown in Saudi time, whatever the viewer's device clock says. */
const intl = (lang: Locale) => (lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB');

export function formatDate(iso: string | null, lang: Locale): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(intl(lang), {
    timeZone: ACADEMY_TIME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso));
}

export function formatDateTime(iso: string | null, lang: Locale): string {
  if (!iso) return '';
  return new Intl.DateTimeFormat(intl(lang), {
    timeZone: ACADEMY_TIME_ZONE,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** "16:00" → "4:00 م" / "4:00 pm" */
export function formatClock(hhmm: string, lang: Locale): string {
  return new Intl.DateTimeFormat(intl(lang), {
    timeZone: 'UTC',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(`2000-01-01T${hhmm}:00Z`));
}

/** ISO instant → value for <input type="datetime-local">, in Saudi time (+03:00, no DST). */
export function toSaudiLocalInput(iso: string | null): string {
  if (!iso) return '';
  return new Date(new Date(iso).getTime() + 3 * 3_600_000).toISOString().slice(0, 16);
}

/** <input type="datetime-local"> value typed in Saudi time → ISO with offset; '' → null. */
export function fromSaudiLocalInput(value: string): string | null {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value) ? `${value}:00${ACADEMY_UTC_OFFSET}` : null;
}

/** ISO instant → "4:00 م" in Saudi time. */
export function formatTime(iso: string, lang: Locale): string {
  return new Intl.DateTimeFormat(intl(lang), {
    timeZone: ACADEMY_TIME_ZONE,
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso));
}

/** The Saudi calendar day (YYYY-MM-DD) of an instant. */
export const saudiDayOf = (iso: string | Date) =>
  new Date(new Date(iso).getTime() + 3 * 3_600_000).toISOString().slice(0, 10);

/**
 * A Saudi week (Sunday to Saturday), `offset` weeks from the current one: its seven days and
 * the instants that bound it, for querying sessions.
 */
export function saudiWeek(offset = 0, now = new Date()) {
  const today = new Date(`${saudiDayOf(now)}T00:00:00Z`);
  const start = new Date(today);
  start.setUTCDate(today.getUTCDate() - today.getUTCDay() + offset * 7);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(start.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
  const from = new Date(`${days[0]}T00:00:00${ACADEMY_UTC_OFFSET}`).toISOString();
  const end = new Date(start);
  end.setUTCDate(start.getUTCDate() + 7);
  const to = new Date(
    `${end.toISOString().slice(0, 10)}T00:00:00${ACADEMY_UTC_OFFSET}`,
  ).toISOString();
  return { days, from, to };
}

/** "YYYY-MM-DD" (a Saudi day) → "الأحد 7 ديسمبر". */
export function formatDay(day: string, lang: Locale): string {
  return new Intl.DateTimeFormat(intl(lang), {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(`${day}T12:00:00Z`));
}
