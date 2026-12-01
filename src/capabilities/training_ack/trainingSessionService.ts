import { getCoreClient } from '@/lib/supabase';
import {
  filterTrainingSessions,
  nextStatusAfterSubmit,
  validateTrainingSessionDraft,
  type TrainingAttendanceStatus,
  type TrainingSessionFilter,
} from './domain/trainingAckEngine';
import type {
  MyTrainingAttendance,
  TrainingAttendanceRow,
  TrainingSessionRow,
} from './trainingAckTypes';

export type {
  MyTrainingAttendance,
  TrainingAttendanceRow,
  TrainingSessionRow,
} from './trainingAckTypes';

export type TrainingAttendanceInput = {
  memberId: string;
  status: TrainingAttendanceStatus;
};

export type TrainingSessionWriteInput = {
  title: string;
  heldAt: string;
  courseId?: string | null;
  instructorMemberId?: string | null;
  instructorName?: string | null;
  location?: string | null;
  intendedReviewerMemberId?: string | null;
  intendedApproverMemberId?: string | null;
  createdBy?: string | null;
};

export async function listTrainingSessions(
  organizationId: string,
  filter: TrainingSessionFilter = {},
): Promise<TrainingSessionRow[]> {
  const client = getCoreClient();
  const { data, error } = await client
    .from('training_sessions')
    .select('*')
    .eq('organization_id', organizationId)
    .order('held_at', { ascending: false });
  if (error) throw error;
  const rows = (data as TrainingSessionRow[]) || [];
  return filterTrainingSessions(rows, filter);
}

export async function listAttendanceForSession(
  organizationId: string,
  sessionId: string,
): Promise<TrainingAttendanceRow[]> {
  const client = getCoreClient();
  const { data, error } = await client
    .from('training_attendance')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('session_id', sessionId)
    .order('recorded_at', { ascending: true });
  if (error) throw error;
  return (data as TrainingAttendanceRow[]) || [];
}

export async function createTrainingSession(
  organizationId: string,
  input: TrainingSessionWriteInput,
): Promise<TrainingSessionRow> {
  const check = validateTrainingSessionDraft({
    title: input.title,
    heldAt: input.heldAt,
  });
  if (check.ok === false) throw new Error(check.reason);
  const route = nextStatusAfterSubmit({
    reviewerMemberId: input.intendedReviewerMemberId,
    approverMemberId: input.intendedApproverMemberId,
  });
  if (route.ok === false) throw new Error(route.reason);
  if (!input.createdBy) throw new Error('조직 멤버 정보가 없습니다.');

  const client = getCoreClient();
  const { data, error } = await client
    .from('training_sessions')
    .insert({
      organization_id: organizationId,
      course_id: input.courseId ?? null,
      title: input.title.trim(),
      held_at: new Date(input.heldAt).toISOString(),
      instructor_member_id: input.instructorMemberId ?? null,
      instructor_name: input.instructorName?.trim() || null,
      location: input.location?.trim() || null,
      created_by: input.createdBy,
      status: 'DRAFT',
      intended_reviewer_member_id: input.intendedReviewerMemberId || null,
      intended_approver_member_id: input.intendedApproverMemberId || null,
    })
    .select()
    .single();
  if (error) throw error;
  return data as TrainingSessionRow;
}

export async function updateTrainingSession(
  organizationId: string,
  sessionId: string,
  input: TrainingSessionWriteInput,
): Promise<TrainingSessionRow> {
  const check = validateTrainingSessionDraft({
    title: input.title,
    heldAt: input.heldAt,
  });
  if (check.ok === false) throw new Error(check.reason);
  const route = nextStatusAfterSubmit({
    reviewerMemberId: input.intendedReviewerMemberId,
    approverMemberId: input.intendedApproverMemberId,
  });
  if (route.ok === false) throw new Error(route.reason);

  const client = getCoreClient();
  const { data, error } = await client
    .from('training_sessions')
    .update({
      course_id: input.courseId ?? null,
      title: input.title.trim(),
      held_at: new Date(input.heldAt).toISOString(),
      instructor_member_id: input.instructorMemberId ?? null,
      instructor_name: input.instructorName?.trim() || null,
      location: input.location?.trim() || null,
      intended_reviewer_member_id: input.intendedReviewerMemberId || null,
      intended_approver_member_id: input.intendedApproverMemberId || null,
      updated_at: new Date().toISOString(),
    })
    .eq('organization_id', organizationId)
    .eq('id', sessionId)
    .eq('status', 'DRAFT')
    .select()
    .single();
  if (error) throw error;
  return data as TrainingSessionRow;
}

export async function deleteTrainingSession(
  organizationId: string,
  sessionId: string,
): Promise<void> {
  const client = getCoreClient();
  const { error } = await client
    .from('training_sessions')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', sessionId);
  if (error) throw error;
}

export async function replaceTrainingAttendance(
  sessionId: string,
  rows: TrainingAttendanceInput[],
): Promise<void> {
  const client = getCoreClient();
  const payload = rows.map((row) => ({
    member_id: row.memberId,
    status: row.status,
  }));
  const { error } = await client.rpc('replace_training_attendance', {
    p_session_id: sessionId,
    p_rows: payload,
  });
  if (error) throw error;
}

export async function submitTrainingSession(sessionId: string): Promise<void> {
  const client = getCoreClient();
  const { error } = await client.rpc('submit_training_session', {
    p_session_id: sessionId,
  });
  if (error) throw error;
}

export async function decideTrainingSession(
  sessionId: string,
  action: 'approve' | 'reject',
  comment?: string | null,
): Promise<void> {
  const client = getCoreClient();
  const { error } = await client.rpc('decide_training_session', {
    p_session_id: sessionId,
    p_action: action,
    p_comment: comment ?? null,
  });
  if (error) throw error;
}

export async function listMyTrainingAttendance(
  organizationId: string,
  memberId: string,
): Promise<MyTrainingAttendance[]> {
  const client = getCoreClient();
  const { data, error } = await client
    .from('training_attendance')
    .select('*')
    .eq('organization_id', organizationId)
    .eq('member_id', memberId)
    .order('recorded_at', { ascending: false });
  if (error) throw error;
  const rows = (data as TrainingAttendanceRow[]) || [];
  if (rows.length === 0) return [];

  const sessionIds = [...new Set(rows.map((r) => r.session_id))];
  const { data: sessions, error: sessionError } = await client
    .from('training_sessions')
    .select('id, title, held_at, instructor_name')
    .eq('organization_id', organizationId)
    .in('id', sessionIds);
  if (sessionError) throw sessionError;
  const sessionMap = new Map(
    ((sessions ?? []) as Array<{
      id: string;
      title: string;
      held_at: string;
      instructor_name: string | null;
    }>).map((s) => [s.id, s]),
  );

  return rows.map((row) => {
    const s = sessionMap.get(row.session_id);
    return {
      ...row,
      session_title: s?.title?.trim() || '교육 실시',
      held_at: s?.held_at ?? row.recorded_at,
      instructor_label: s?.instructor_name?.trim() || '—',
    };
  });
}
