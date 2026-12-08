/**
 * 인사 직급(organization_roles)과 앱·담당 직무를 구분하기 위한 가드.
 * 과거 시드가 업무 역할을 직급으로 넣었던 이름을 배정 드롭다운에서 제외한다.
 */

/** 로컬/레거시 시드에 직급으로 들어갔던 업무 역할 명칭 */
export const LEGACY_DUTY_LIKE_ORG_ROLE_NAMES = [
  'MBO 승인자',
  '총무/시설 관리자',
] as const;

const DUTY_LIKE_NAME_SET = new Set<string>(
  LEGACY_DUTY_LIKE_ORG_ROLE_NAMES.map((n) => n.trim().toLowerCase()),
);

/** 직급 배정 UI에서 제외할 업무 역할 명칭인지 */
export function isDutyLikeOrgRoleName(name: string | null | undefined): boolean {
  const key = (name ?? '').trim().toLowerCase();
  if (!key) return false;
  return DUTY_LIKE_NAME_SET.has(key);
}

/** 인사 직급만 (배정 드롭다운·프로비저닝용) */
export function filterHrRankRoles<T extends { name: string }>(roles: readonly T[]): T[] {
  return roles.filter((role) => !isDutyLikeOrgRoleName(role.name));
}
