/**
 * MBO 계획 상신 ↔ approval_workflow 연계 (순수 도메인)
 */

export function readMboRequirePlanApproval(
  settings: Record<string, unknown> | null | undefined
): boolean {
  if (!settings) return true;
  const nested = (settings.mbo ?? settings.capability_mbo ?? {}) as Record<string, unknown>;
  if (typeof nested.require_plan_approval === 'boolean') {
    return nested.require_plan_approval;
  }
  if (typeof settings.require_plan_approval === 'boolean') {
    return settings.require_plan_approval;
  }
  return true;
}

export function canSubmitMboPlanToApprovalWorkflow(input: {
  requirePlanApproval: boolean;
  hasApprovalWorkflow: boolean;
  objectiveStatus: string;
}): { allowed: boolean; reason?: string } {
  if (input.objectiveStatus !== 'draft' && input.objectiveStatus !== 'rejected') {
    return { allowed: false, reason: '초안 또는 반려 상태의 목표만 상신할 수 있습니다.' };
  }
  if (!input.requirePlanApproval) {
    return { allowed: true };
  }
  if (!input.hasApprovalWorkflow) {
    return {
      allowed: false,
      reason: '계획 승인 필수인데 전자결재(approval_workflow)가 비활성입니다.',
    };
  }
  return { allowed: true };
}

export function buildMboPlanApprovalContent(input: {
  title: string;
  description?: string | null;
  successCriteria?: string | null;
  ownerName?: string | null;
}): Record<string, unknown> {
  return {
    kind: 'mbo_plan',
    title: input.title,
    description: input.description ?? '',
    success_criteria: input.successCriteria ?? '',
    owner_name: input.ownerName ?? '',
  };
}

/**
 * 목표 상세의 "승인 요청"이 어디로 가는지 (순수 판정).
 *
 * - `mbo_submit`     : 전자결재를 거치지 않고 목표를 바로 `submitted`(승인 요청)로 바꾼다.
 *                      시범 운영에서 전자결재가 범위 밖이면 항상 이 경로 — 목표 승인·반려는 MBO 목표 상세에서 한다.
 * - `e_approval`     : 전자결재 상신 모달(MboPlanApprovalModal)을 연다.
 * - `blocked_warning`: 계획 승인이 필수인데 전자결재 capability가 꺼져 있어 상신할 곳이 없다(기존 경고).
 */
export type MboPlanApprovalRequestRoute = 'mbo_submit' | 'e_approval' | 'blocked_warning';

export function resolveMboPlanApprovalRequestRoute(input: {
  requirePlanApproval: boolean;
  hasApprovalWorkflow: boolean;
  /** 전자결재(플랫폼 기능)가 시범 운영 범위 안인지 */
  eApprovalInScope: boolean;
}): MboPlanApprovalRequestRoute {
  if (!input.eApprovalInScope) return 'mbo_submit';
  if (input.requirePlanApproval && input.hasApprovalWorkflow) return 'e_approval';
  if (input.requirePlanApproval && !input.hasApprovalWorkflow) return 'blocked_warning';
  return 'mbo_submit';
}
