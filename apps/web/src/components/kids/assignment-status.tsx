import type { LearnerAssignment } from '@masaqy/contracts';
import { Badge } from '@masaqy/ui';
import type { Dictionary } from '@/lib/i18n';

/** Where the child stands on an assignment: not handed in, handed in, or reviewed. */
export function AssignmentStatus({
  a,
  t,
}: {
  a: LearnerAssignment;
  t: Dictionary['kids']['assignments'];
}) {
  const s = a.submission;
  if (!s) return <Badge tone="sun">{t.statusTodo}</Badge>;
  if (s.status === 'REVIEWED') return <Badge tone="success">{t.statusReviewed}</Badge>;
  return <Badge tone="sky">{s.late ? t.late : t.statusSent}</Badge>;
}
