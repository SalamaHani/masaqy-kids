import { AssignmentDetail, type AssignmentPageProps } from '../../../admin/assignment-detail';

/** The trainer reviews their group's work with the same screen as the admin. */
export default function TrainerAssignment(props: AssignmentPageProps) {
  return <AssignmentDetail {...props} area="trainer" />;
}
