/**
 * MBO 목표 쓰기·잠금 권한 판정 (docs/specs/mbo.md §3, §9 규칙 8·9·14·19, D3·D8·D11).
 * 서버 SoT: migrations/domain/056_mbo_p0_write_lock.sql
 *   - canManageMboGoalRecord ↔ core.can_manage_mbo_goal_record (삭제·공개 범위)
 *   - canWriteMboGoal        ↔ core.can_write_mbo_goal (수정·상태 전이)
 *   - canCreateMboGoalNow    ↔ core.can_create_mbo_goal_now (잠금 중 등록)
 *   - 잠금 중 내용 수정 금지 ↔ core.mbo_objectives_guard 트리거 (우회 없음)
 */

import { isOrgAdministratorRole } from '@/core/auth/permissionsRole';

export type MboGoalActor = {
  viewerUserId: string | null | undefined;
  /** 조직 관리자(`organization_members.role = 'admin'`, 059 — owner 는 관리자가 아니다) */
  isAdmin: boolean;
  /** `mbo:goals:write` 명시 위임 */
  hasGoalsWrite: boolean;
  /** 대상 담당자를 관리하는 조직장인지 (DESCENDANTS 하위 트리) */
  managesUser: (userId: string) => boolean;
};

/** 삭제·공개 범위 변경: 담당자 본인 · 관리자(admin) · mbo:goals:write */
export function canManageMboGoalRecord(actor: MboGoalActor, ownerId: string | null | undefined): boolean {
  if (actor.isAdmin || actor.hasGoalsWrite) return true;
  return Boolean(ownerId && actor.viewerUserId && ownerId === actor.viewerUserId);
}

/** 목표 쓰기(수정·상태 전이): 위 + 담당자를 관리하는 조직장 */
export function canWriteMboGoal(actor: MboGoalActor, ownerId: string | null | undefined): boolean {
  if (canManageMboGoalRecord(actor, ownerId)) return true;
  return Boolean(ownerId && actor.managesUser(ownerId));
}

/** 목표 내용 직접 수정: 잠금 중에는 누구도 불가 (D3·D8) — 변경 승인 요청만 */
export function canDirectlyEditMboGoalContent(
  actor: MboGoalActor,
  ownerId: string | null | undefined,
  goalsLocked: boolean,
): boolean {
  if (goalsLocked) return false;
  return canWriteMboGoal(actor, ownerId);
}

/** 잠금 중 새 목표 등록: 관리자(admin) 또는 조직장(DESCENDANTS)만 (D11) */
export function canCreateMboGoalNow(input: {
  goalsLocked: boolean;
  isAdmin: boolean;
  isOrgHead: boolean;
}): boolean {
  if (!input.goalsLocked) return true;
  return input.isAdmin || input.isOrgHead;
}

/**
 * MBO에서 "관리자"는 조직 관리자(admin)만이다 (서버 app.is_org_administrator, 059).
 * owner 는 직급(대표이사 → 회사 목표 작성)·조직도 배치(DESCENDANTS → 하위 조직 관리)로만 권한을 가진다.
 * 클라이언트 isOrgAdmin(role)은 manager도 포함하므로 쓰지 않는다.
 */
export function isMboOrgAdminRole(role: string | null | undefined): boolean {
  return isOrgAdministratorRole(role);
}

/**
 * 등록 시 목표치(target_value) — 비중이 아니라 목표 문장(핵심 성공 기준)을 저장한다 (G3, 규칙 22).
 */
export function resolveCreateTargetValue(successCriteria: string | null | undefined): string | null {
  const text = (successCriteria ?? '').trim();
  return text.length > 0 ? text : null;
}
