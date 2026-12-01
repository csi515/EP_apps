import type { TrainingCourseStatus } from './domain/trainingAckEngine';

export type TrainingCourseRow = {
  id: string;
  organization_id: string;
  title: string;
  body: string;
  status: TrainingCourseStatus;
  revision: number;
  created_by: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type TrainingAssigneeRow = {
  id: string;
  organization_id: string;
  course_id: string;
  department_id: string | null;
  member_id: string | null;
};

export type TrainingAcknowledgmentRow = {
  id: string;
  organization_id: string;
  course_id: string;
  member_id: string;
  course_revision: number;
  acked_at: string;
  user_agent: string | null;
};

export type MyTrainingCourse = TrainingCourseRow & {
  assigned: boolean;
  acknowledgment: TrainingAcknowledgmentRow | null;
};

export type TrainingAttendanceStatus = 'PRESENT' | 'ABSENT' | 'EXCUSED';

export type TrainingSessionStatus =
  | 'DRAFT'
  | 'REVIEW_PENDING'
  | 'APPROVAL_PENDING'
  | 'APPROVED';

export type TrainingSessionRow = {
  id: string;
  organization_id: string;
  course_id: string | null;
  title: string;
  held_at: string;
  instructor_member_id: string | null;
  instructor_name: string | null;
  location: string | null;
  created_by: string | null;
  status: TrainingSessionStatus;
  intended_reviewer_member_id: string | null;
  intended_approver_member_id: string | null;
  submitted_at: string | null;
  approved_at: string | null;
  decision_comment: string | null;
  created_at: string;
  updated_at: string;
};

export type TrainingAttendanceRow = {
  id: string;
  organization_id: string;
  session_id: string;
  member_id: string;
  status: TrainingAttendanceStatus;
  recorded_by: string | null;
  recorded_at: string;
};

export type MyTrainingAttendance = TrainingAttendanceRow & {
  session_title: string;
  held_at: string;
  instructor_label: string;
};
