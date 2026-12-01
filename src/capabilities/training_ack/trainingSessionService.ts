import { getCoreClient } from '@/lib/supabase';
import {
  filterTrainingSessions,
  nextStatusAfterSubmit,
  validateTrainingAttachment,
  validateTrainingSessionDraft,
  type TrainingAttendanceStatus,
  type TrainingAttachmentKind,
  type TrainingSessionFilter,
  type TrainingSessionStatus,
} from './domain/trainingAckEngine';
import type {
  MyTrainingAttendance,
  TrainingAttendanceRow,
  TrainingSessionAttachmentRow,
  TrainingSessionRow,
} from './trainingAckTypes';

export type {
  MyTrainingAttendance,
  TrainingAttendanceRow,
  TrainingSessionAttachmentRow,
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

/** @deprecated Prefer replaceSessionNominees — DRAFT only via RPC wrapper */
export async function replaceTrainingAttendance(
  sessionId: string,
  rows: TrainingAttendanceInput[],
): Promise<void> {
  await replaceSessionNominees(
    sessionId,
    rows.map((row) => row.memberId),
  );
}

export async function replaceSessionNominees(
  sessionId: string,
  memberIds: string[],
): Promise<void> {
  const client = getCoreClient();
  const { error } = await client.rpc('replace_training_session_nominees', {
    p_session_id: sessionId,
    p_member_ids: memberIds,
  });
  if (error) throw error;
}

/** 비-DRAFT: manage만 누락 인원 INSERT-only */
export async function addSessionNominees(
  sessionId: string,
  memberIds: string[],
): Promise<number> {
  const client = getCoreClient();
  const { data, error } = await client.rpc('add_training_session_nominees', {
    p_session_id: sessionId,
    p_member_ids: memberIds,
  });
  if (error) throw error;
  return typeof data === 'number' ? data : Number(data ?? 0);
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

export async function listSessionAttachments(
  organizationId: string,
  sessionId: string,
  opts?: { includeContent?: boolean },
): Promise<TrainingSessionAttachmentRow[]> {
  const client = getCoreClient();
  const query = opts?.includeContent
    ? client
        .from('training_session_attachments')
        .select(
          'id,organization_id,session_id,kind,file_name,mime_type,byte_size,storage_path,uploaded_by,uploaded_at,created_at,content',
        )
    : client
        .from('training_session_attachments')
        .select(
          'id,organization_id,session_id,kind,file_name,mime_type,byte_size,storage_path,uploaded_by,uploaded_at,created_at',
        );
  const { data, error } = await query
    .eq('organization_id', organizationId)
    .eq('session_id', sessionId)
    .order('uploaded_at', { ascending: true });
  if (error) throw error;
  const rows = (data as unknown as Array<Record<string, unknown>>) || [];
  return rows.map((row) => ({
    id: String(row.id),
    organization_id: String(row.organization_id),
    session_id: String(row.session_id),
    kind: row.kind as TrainingAttachmentKind,
    file_name: String(row.file_name),
    mime_type: String(row.mime_type),
    byte_size: Number(row.byte_size),
    storage_path: String(row.storage_path),
    content_base64: typeof row.content === 'string' ? row.content : null,
    uploaded_by: (row.uploaded_by as string | null) ?? null,
    uploaded_at: String(row.uploaded_at),
    created_at: String(row.created_at),
  }));
}

export async function uploadSessionAttachment(input: {
  organizationId: string;
  sessionId: string;
  kind: TrainingAttachmentKind;
  fileName: string;
  mimeType: string;
  bytes: Uint8Array;
  uploadedBy: string | null;
}): Promise<TrainingSessionAttachmentRow> {
  const existing = await listSessionAttachments(input.organizationId, input.sessionId);
  const photos = existing.filter((a) => a.kind === 'PHOTO').length;
  const materials = existing.filter((a) => a.kind === 'MATERIAL').length;
  const check = validateTrainingAttachment({
    kind: input.kind,
    mimeType: input.mimeType,
    byteSize: input.bytes.byteLength,
    existingPhotoCount: photos,
    existingMaterialCount: materials,
  });
  if (check.ok === false) throw new Error(check.reason);

  const id = crypto.randomUUID();
  const storage_path = `${input.organizationId}/${input.sessionId}/${id}`;
  const client = getCoreClient();
  const contentB64 = bytesToBase64(input.bytes);
  const { data, error } = await client
    .from('training_session_attachments')
    .insert({
      id,
      organization_id: input.organizationId,
      session_id: input.sessionId,
      kind: input.kind,
      file_name: input.fileName,
      mime_type: input.mimeType,
      byte_size: input.bytes.byteLength,
      storage_path,
      content: contentB64,
      uploaded_by: input.uploadedBy,
    })
    .select(
      'id,organization_id,session_id,kind,file_name,mime_type,byte_size,storage_path,uploaded_by,uploaded_at,created_at',
    )
    .single();
  if (error) throw error;
  const row = data as Record<string, unknown>;
  return {
    id: String(row.id),
    organization_id: String(row.organization_id),
    session_id: String(row.session_id),
    kind: row.kind as TrainingAttachmentKind,
    file_name: String(row.file_name),
    mime_type: String(row.mime_type),
    byte_size: Number(row.byte_size),
    storage_path: String(row.storage_path),
    content_base64: contentB64,
    uploaded_by: (row.uploaded_by as string | null) ?? null,
    uploaded_at: String(row.uploaded_at),
    created_at: String(row.created_at),
  };
}

export async function deleteSessionAttachment(
  organizationId: string,
  attachmentId: string,
): Promise<void> {
  const client = getCoreClient();
  const { error } = await client
    .from('training_session_attachments')
    .delete()
    .eq('organization_id', organizationId)
    .eq('id', attachmentId);
  if (error) throw error;
}

export { base64ToBytes, bytesToBase64 };

export async function confirmMySessionAttendance(
  sessionId: string,
  userAgent?: string | null,
): Promise<TrainingAttendanceRow> {
  const client = getCoreClient();
  const { data, error } = await client.rpc('confirm_training_session_attendance', {
    p_session_id: sessionId,
    p_user_agent: userAgent ?? null,
  });
  if (error) throw error;
  return data as TrainingAttendanceRow;
}

export async function setAttendanceOutcome(
  sessionId: string,
  memberId: string,
  status: Extract<TrainingAttendanceStatus, 'ABSENT' | 'EXCUSED'>,
): Promise<TrainingAttendanceRow> {
  const client = getCoreClient();
  const { data, error } = await client.rpc('set_training_attendance_outcome', {
    p_session_id: sessionId,
    p_member_id: memberId,
    p_status: status,
  });
  if (error) throw error;
  return data as TrainingAttendanceRow;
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
    .select('id, title, held_at, instructor_name, status')
    .eq('organization_id', organizationId)
    .in('id', sessionIds);
  if (sessionError) throw sessionError;
  const sessionMap = new Map(
    ((sessions ?? []) as Array<{
      id: string;
      title: string;
      held_at: string;
      instructor_name: string | null;
      status: TrainingSessionStatus;
    }>).map((s) => [s.id, s]),
  );

  const mapped = rows.map((row) => {
    const s = sessionMap.get(row.session_id);
    return {
      ...row,
      session_title: s?.title?.trim() || '교육 실시',
      held_at: s?.held_at ?? row.recorded_at,
      instructor_label: s?.instructor_name?.trim() || '—',
      session_status: s?.status ?? 'APPROVED',
    };
  });

  // 미확인 우선
  mapped.sort((a, b) => {
    const aPending = a.confirmed_at ? 1 : 0;
    const bPending = b.confirmed_at ? 1 : 0;
    if (aPending !== bPending) return aPending - bPending;
    return new Date(b.held_at).getTime() - new Date(a.held_at).getTime();
  });
  return mapped;
}
