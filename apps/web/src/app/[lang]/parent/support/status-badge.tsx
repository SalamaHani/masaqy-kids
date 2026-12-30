import type { TicketStatus } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';

const TONE = { OPEN: 'sun', ANSWERED: 'success', CLOSED: 'neutral' } as const;

export function StatusBadge({ status, label }: { status: TicketStatus; label: string }) {
  return <Badge tone={TONE[status]}>{label}</Badge>;
}
