import { BadRequestException } from '@nestjs/common';
import { REPORT_MAX_DAYS } from '@masaqy/contracts';

const DAY = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The period of an admin report (ADR 0020): ?from=YYYY-MM-DD&to=YYYY-MM-DD, both days included.
 * Default: the last 30 days. Longer than REPORT_MAX_DAYS, or a backwards range, is refused.
 */
export function reportRange(q: { from?: unknown; to?: unknown }, now = new Date()) {
  const day = (v: unknown, name: string): Date | null => {
    if (v === undefined || v === '') return null;
    if (typeof v !== 'string' || !DATE.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`)))
      throw new BadRequestException(`${name}: use a date like 2026-12-01`);
    return new Date(`${v}T00:00:00Z`);
  };
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const toDay = day(q.to, 'to') ?? today;
  const to = new Date(toDay.getTime() + DAY); // exclusive end
  const from = day(q.from, 'from') ?? new Date(to.getTime() - 30 * DAY);
  if (from >= to) throw new BadRequestException('from: must be before to');
  if ((to.getTime() - from.getTime()) / DAY > REPORT_MAX_DAYS)
    throw new BadRequestException(`to: a report covers at most ${REPORT_MAX_DAYS} days`);
  return { from, to, range: { from: from.toISOString(), to: to.toISOString() } };
}
