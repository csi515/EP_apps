import { getSession } from '@/core/auth/services/authService';
import { getCoreClient } from '@/lib/supabase/client';
import type { Json } from '@/lib/supabase/database.types';
import { generateSopDocNo, getNextSequenceNumber } from '../domain/sopNumberingAndAuditEngine';
import {
  addStep,
  buildSnapshotPayload,
  emptyDocumentBody,
  mergeSnapshotWithAuditMeta,
  readDocumentBody,
  type RejectionNote,
  type SopDocumentBody,
} from '../domain/sopStepDocument';
import { mapSopRiskRpcError } from '../ui/sopRiskUiCopy';

export { listOrgMembers } from './listOrgMembers';

const PROCESS_NAME_MAX = 64;

function throwMappedRpc(error: { message?: string } | null): never {
  throw new Error(mapSopRiskRpcError(error?.message ?? '요청에 실패했습니다.'));
}

async function requireSessionUserId(): Promise<string> {
  const session = await getSession();
  const userId = session?.user?.id?.trim();
  if (!userId) throw new Error('로그인이 필요합니다.');
  return userId;
}

export type RiskAssessmentRow = {
  id: string;
  organization_id: string;
  department_id: string | null;
  document_no: string;
  title: string;
  process_name: string;
  current_version: number;
  status: string;
  created_by: string;
  snapshot_payload: Record<string, unknown>;
  occasional_review_required: boolean;
  created_at: string;
  updated_at: string;
};

export type ApprovalLineRow = {
  id: string;
  assessment_id: string;
  organization_id: string;
  step_order: number;
  step_type: string;
  assignee_id: string;
  assignee_name: string | null;
  action_status: string;
  comment: string | null;
  signature_data: string | null;
  action_at: string | null;
};

export type RevisionRow = {
  id: string;
  assessment_id: string;
  version: number;
  revision_type: string;
  revision_reason: string;
  snapshot_payload: Record<string, unknown>;
  approved_by: string;
  approved_at: string;
};

export async function listMyPendingApprovalLines(userId: string): Promise<ApprovalLineRow[]> {
  const client = getCoreClient();
  const { data, error } = await client
    .from('document_approval_lines' as never)
    .select('*')
    .eq('assignee_id', userId)
    .eq('action_status', 'WAIT')
    .order('created_at', { ascending: false });
  if (error) throwMappedRpc(error);
  return (data ?? []) as ApprovalLineRow[];
}

export async function listRiskAssessments(organizationId: string): Promise<RiskAssessmentRow[]> {
  const client = getCoreClient();
  const { data, error } = await client
    .from('risk_assessments' as never)
    .select('*')
    .eq('organization_id', organizationId)
    .order('updated_at', { ascending: false });
  if (error) throwMappedRpc(error);
  return (data ?? []) as RiskAssessmentRow[];
}

export async function listApprovalLines(assessmentId: string): Promise<ApprovalLineRow[]> {
  const client = getCoreClient();
  const { data, error } = await client
    .from('document_approval_lines' as never)
    .select('*')
    .eq('assessment_id', assessmentId)
    .order('step_order', { ascending: true });
  if (error) throwMappedRpc(error);
  return (data ?? []) as ApprovalLineRow[];
}

export async function listRevisions(assessmentId: string): Promise<RevisionRow[]> {
  const client = getCoreClient();
  const { data, error } = await client
    .from('risk_assessment_revisions' as never)
    .select('*')
    .eq('assessment_id', assessmentId)
    .order('version', { ascending: true });
  if (error) throwMappedRpc(error);
  return (data ?? []) as RevisionRow[];
}

export async function submitForReview(assessmentId: string, reviewerId: string): Promise<void> {
  const client = getCoreClient();
  const { error } = await client.rpc('submit_risk_assessment_for_review', {
    p_assessment_id: assessmentId,
    p_reviewer_id: reviewerId,
  });
  if (error) throwMappedRpc(error);
}

export async function approveStep(input: {
  assessmentId: string;
  stepOrder: number;
  comment?: string;
  signature: string;
  nextAssigneeId?: string | null;
}): Promise<void> {
  const client = getCoreClient();
  const { error } = await client.rpc('approve_risk_assessment_step', {
    p_assessment_id: input.assessmentId,
    p_step_order: input.stepOrder,
    p_comment: input.comment ?? null,
    p_signature: input.signature,
    p_next_assignee_id: input.nextAssigneeId ?? null,
  });
  if (error) throwMappedRpc(error);
}

export async function rejectStep(input: {
  assessmentId: string;
  stepOrder: number;
  rejectReason: string;
}): Promise<void> {
  const client = getCoreClient();
  const { error } = await client.rpc('reject_risk_assessment_step', {
    p_assessment_id: input.assessmentId,
    p_step_order: input.stepOrder,
    p_reject_reason: input.rejectReason,
  });
  if (error) throwMappedRpc(error);
}

export async function reviseAssessment(input: {
  assessmentId: string;
  revisionType: 'PERIODIC' | 'OCCASIONAL';
  revisionReason: string;
}): Promise<void> {
  const client = getCoreClient();
  const { error } = await client.rpc('revise_risk_assessment', {
    p_assessment_id: input.assessmentId,
    p_revision_type: input.revisionType,
    p_revision_reason: input.revisionReason,
  });
  if (error) throwMappedRpc(error);
}

function asJson(value: Record<string, unknown>): Json {
  return value as Json;
}

export async function createDraftRiskAssessment(input: {
  organizationId: string;
  departmentId: string | null;
  deptCode: string;
  deptName: string;
  processName: string;
  existingDocNos: readonly string[];
}): Promise<RiskAssessmentRow> {
  const client = getCoreClient();
  const userId = await requireSessionUserId();
  const processName = input.processName.trim();
  if (!processName) throw new Error('공정 / 작업 명칭을 입력해 주세요.');
  if (processName.length > PROCESS_NAME_MAX) {
    throw new Error(`공정 / 작업 명칭은 ${PROCESS_NAME_MAX}자 이내로 입력해 주세요.`);
  }

  const deptCode = (input.deptCode || 'GEN').trim().toUpperCase();
  const docNo = generateSopDocNo(
    deptCode,
    getNextSequenceNumber(input.existingDocNos, deptCode)
  );
  const body = addStep(emptyDocumentBody().steps);
  const snapshot = buildSnapshotPayload({
    ...emptyDocumentBody(),
    steps: body,
    deptCode,
    deptName: input.deptName.trim() || deptCode,
    prohibitedActions: ['보호구 미착용 상태 작업 금지'],
  });

  const { data, error } = await client
    .from('risk_assessments')
    .insert({
      organization_id: input.organizationId,
      department_id: input.departmentId,
      document_no: docNo,
      title: processName.slice(0, 128),
      process_name: processName,
      current_version: 1,
      status: 'DRAFT',
      created_by: userId,
      snapshot_payload: asJson(snapshot),
    })
    .select('*')
    .single();
  if (error) throwMappedRpc(error);
  return data as RiskAssessmentRow;
}

function mergeRejectionHistory(local: RejectionNote[], remote: RejectionNote[]): RejectionNote[] {
  const byId = new Map<string, RejectionNote>();
  for (const note of remote) byId.set(note.id, note);
  for (const note of local) if (!byId.has(note.id)) byId.set(note.id, note);
  return [...byId.values()];
}

export async function deleteDraftRiskAssessment(assessmentId: string): Promise<void> {
  const client = getCoreClient();
  const { error } = await client
    .from('risk_assessments')
    .delete()
    .eq('id', assessmentId)
    .eq('status', 'DRAFT');
  if (error) throwMappedRpc(error);
}

export async function saveDraftRiskAssessment(input: {
  assessmentId: string;
  processName: string;
  body: SopDocumentBody;
}): Promise<RiskAssessmentRow> {
  const client = getCoreClient();
  const current = await client
    .from('risk_assessments')
    .select('snapshot_payload')
    .eq('id', input.assessmentId)
    .maybeSingle();
  if (current.error) throwMappedRpc(current.error);
  const previousSnapshot = current.data?.snapshot_payload;
  const previous = readDocumentBody(previousSnapshot);
  const title = input.processName.trim();
  if (title.length > PROCESS_NAME_MAX) {
    throw new Error(`공정 / 작업 명칭은 ${PROCESS_NAME_MAX}자 이내로 입력해 주세요.`);
  }
  const { data, error } = await client
    .from('risk_assessments')
    .update({
      title: title.slice(0, 128),
      process_name: title,
      snapshot_payload: asJson(
        mergeSnapshotWithAuditMeta(
          buildSnapshotPayload({
            ...input.body,
            rejectionHistory: mergeRejectionHistory(input.body.rejectionHistory, previous.rejectionHistory),
          }),
          previousSnapshot,
        )
      ),
      updated_at: new Date().toISOString(),
    })
    .eq('id', input.assessmentId)
    .eq('status', 'DRAFT')
    .select('*')
    .single();
  if (error) throwMappedRpc(error);
  return data as RiskAssessmentRow;
}
