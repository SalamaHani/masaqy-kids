/**
 * Turns what people type into E.164. Saudi numbers are the default:
 *   0501234567, 501234567, 966501234567, 00966501234567, +966 50 123 4567 → +966501234567
 * Other countries must be typed with + or 00. Returns null if it cannot be a phone number.
 */
export function toE164(input: string): string | null {
  const raw = input
    .replace(/[\s\-().]/g, '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  let n: string;
  if (raw.startsWith('+')) n = raw;
  else if (raw.startsWith('00')) n = `+${raw.slice(2)}`;
  else if (/^05\d{8}$/.test(raw)) n = `+966${raw.slice(1)}`;
  else if (/^5\d{8}$/.test(raw)) n = `+966${raw}`;
  else if (/^9665\d{8}$/.test(raw)) n = `+${raw}`;
  else return null;
  return /^\+[1-9]\d{7,14}$/.test(n) ? n : null;
}
