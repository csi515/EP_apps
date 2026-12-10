/**
 * MBO 이원화 잠금: Level-1 목표(Strict) vs Level-2 실행 프로젝트(Flexible)
 */
import { areGoalsLocked, type MboCycleSettings } from './mboCycle';
import type { MboStatus } from './mboEngine';

export type MboGoalLockStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'LOCKED' | 'CHANGE_REQUESTED';

export type MboGoalLockView = {
  lockStatus: MboGoalLockStatus;
  /** KPI·가중치·목표 문장 직접 수정 불가 (잠금 중에는 누구에게도 우회 없음 — D3·D8) */
  isStrictLocked: boolean;
};

const CONFIRMED_STATUSES: readonly MboStatus[] = ['approved', 'in_progress', 'completed'];

export function isCycleGoalsLocked(settings: MboCycleSettings, onDate: Date = new Date()): boolean {
  return areGoalsLocked(settings, onDate);
}

/** Level-2: 간트·체크인·진척은 MBO 잠금과 무관하게 편집 가능 */
export function canEditExecutionProject(): boolean {
  return true;
}

/** 잠금 중에는 누구도(담당자·팀장·admin) 목표 필드를 직접 수정할 수 없다 (D3·D8, 규칙 8). */
export function canEditMboGoalFields(status: MboStatus, cycleLocked: boolean): boolean {
  if (cycleLocked) return false;
  return status === 'draft' || status === 'rejected';
}

export function resolveMboGoalLockView(status: MboStatus, cycleLocked: boolean): MboGoalLockView {
  if (status === 'submitted') {
    return {
      lockStatus: cycleLocked ? 'CHANGE_REQUESTED' : 'PENDING_APPROVAL',
      isStrictLocked: true,
    };
  }
  if (cycleLocked) {
    return { lockStatus: 'LOCKED', isStrictLocked: true };
  }
  return { lockStatus: 'DRAFT', isStrictLocked: false };
}

export function goalLockStatusLabel(lockStatus: MboGoalLockStatus): string {
  switch (lockStatus) {
    case 'LOCKED':
      return '목표 확정';
    case 'PENDING_APPROVAL':
      return '승인 대기';
    case 'CHANGE_REQUESTED':
      return '변경 요청 중';
    default:
      return '수정 가능';
  }
}

/** UI에서는 이모지 대신 상태 문구만 쓴다. 호환용으로 빈 문자열 유지. */
export function goalLockStatusEmoji(_lockStatus: MboGoalLockStatus): string {
  return '';
}

export function countPendingGoalApprovals(
  objectives: readonly { status: MboStatus; ownerId?: string | null }[],
  teamUserIds?: readonly string[],
): number {
  const team = teamUserIds ? new Set(teamUserIds) : null;
  return objectives.filter(
    (o) =>
      o.status === 'submitted' &&
      (!team || (o.ownerId && team.has(o.ownerId))),
  ).length;
}

/** 팀원의 MBO가 확정 잠금(주기 잠금 + 승인 상태)인지 */
export function isMemberMboLocked(
  ownedObjectives: readonly { status: MboStatus }[],
  cycleLocked: boolean,
): boolean {
  if (ownedObjectives.length === 0) return false;
  if (!cycleLocked) return false;
  return ownedObjectives.every((o) => CONFIRMED_STATUSES.includes(o.status) || o.status === 'submitted');
}

/** MBO 목표 확정률: 잠금 대상 중 승인·진행·완료 비율 */
export function computeMboLockRatioLabel(
  objectives: readonly { status: MboStatus; ownerId: string | null }[],
  teamUserIds: readonly string[],
  cycleLocked: boolean,
): { label: string; lockedCount: number; teamSize: number } {
  const owners = teamUserIds.filter(Boolean);
  const teamSize = owners.length;
  if (teamSize === 0) return { label: '0/0명 확정', lockedCount: 0, teamSize: 0 };
  let lockedCount = 0;
  for (const uid of owners) {
    const owned = objectives.filter((o) => o.ownerId === uid);
    if (owned.length === 0) continue;
    const ok = owned.every((o) => {
      if (!cycleLocked) {
        return ['approved', 'in_progress', 'completed'].includes(o.status);
      }
      return CONFIRMED_STATUSES.includes(o.status);
    });
    if (ok) lockedCount += 1;
  }
  return {
    label: `${lockedCount}/${teamSize}명 확정 완료`,
    lockedCount,
    teamSize,
  };
}

export function countMembersMissingCheckin(
  projects: readonly { id: string; ownerId: string | null }[],
  missingProjectIds: readonly string[],
  teamUserIds: readonly string[],
): number {
  const missing = new Set(missingProjectIds);
  const owners = new Set<string>();
  for (const p of projects) {
    if (p.ownerId && missing.has(p.id) && teamUserIds.includes(p.ownerId)) {
      owners.add(p.ownerId);
    }
  }
  return owners.size;
}
