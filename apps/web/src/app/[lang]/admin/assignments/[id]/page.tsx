import { AssignmentDetail, type AssignmentPageProps } from '../../assignment-detail';

export default function AdminAssignment(props: AssignmentPageProps) {
  return <AssignmentDetail {...props} area="admin" />;
}
