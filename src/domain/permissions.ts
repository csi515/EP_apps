import { scopeAllowsResource, type DepartmentScopeType } from '@/core/organizations/departmentScope';
import { isDutyLikeOrgRoleName } from '@/core/organizations/orgRankRoleGuards';
import { isOmnipotentOrgRole } from '@/core/auth/permissionsRole';

/** 사업주 및 위임 관리자가 설정한 직급 권한(JSONB boolean) 판정 및 RBAC 위임 관리 로직. */

export const ROLE_PERMISSION_KEYS = [
  'billing_invoices',
  'attendance',
  'booking',
  'passes',
  'statistics',
  'members_manage',
  'members:manage',
  'roles:assign',
  'org_structure:manage',
  'seat_room',
  'rental_equipment',
  'policies',
  'resources_manage',
  'resources:manage',
  'grievances_manage',
  'feedbacks:read_all',
  'ownership:transfer',
  'shuttle:manage',
  'volunteer:manage',
  'meal_survey:manage',
  'office_supply_request:manage',
  'supply_restock:manage',
  'training_ack:manage',
  'safety:manage',
  'rnd_portal:access',
  'research:read',
  'research:write',
  'research:gate:decide',
  'mbo:goals:read',
  'mbo:goals:write',
  'mbo:evaluations:read_all',
  'mbo:evaluations:approve',
] as const;

export type RolePermissionKey = (typeof ROLE_PERMISSION_KEYS)[number];

export type RolePermissionMap = Record<RolePermissionKey, boolean>;

export const EMPTY_ROLE_PERMISSIONS: RolePermissionMap = {
  billing_invoices: false,
  attendance: true,
  booking: true,
  passes: true,
  statistics: false,
  members_manage: false,
  'members:manage': false,
  'roles:assign': false,
  'org_structure:manage': false,
  seat_room: false,
  rental_equipment: false,
  policies: false,
  resources_manage: false,
  'resources:manage': false,
  grievances_manage: false,
  'feedbacks:read_all': false,
  'ownership:transfer': false,
  'shuttle:manage': false,
  'volunteer:manage': false,
  'meal_survey:manage': false,
  'office_supply_request:manage': false,
  'supply_restock:manage': false,
  'training_ack:manage': false,
  'safety:manage': false,
  'rnd_portal:access': false,
  'research:read': false,
  'research:write': false,
  'research:gate:decide': false,
  'mbo:goals:read': false,
  'mbo:goals:write': false,
  'mbo:evaluations:read_all': false,
  'mbo:evaluations:approve': false,
};

/**
 * 총무/시설 담당 권한 묶음 (테스트·위임 판정용).
 * organization_roles 인사 직급이 아니라, 담당 직무·관리 권한 예시로 사용한다.
 */
export const GENERAL_AFFAIRS_ROLE_TEMPLATE = {
  name: '총무/시설 관리자',
  description: '총무·시설 담당 권한 예시 (앱·담당의 담당 직무로 부여)',
  permissions: {
    'members:manage': true,
    'roles:assign': true,
    'org_structure:manage': true,
    seat_room: true,
    booking: true,
    rental_equipment: true,
    billing_invoices: false,
    attendance: true,
    passes: true,
    policies: false,
    statistics: false,
    resources_manage: true,
    grievances_manage: false,
    'shuttle:manage': true,
    'volunteer:manage': true,
    'meal_survey:manage': true,
    'office_supply_request:manage': true,
    'supply_restock:manage': true,
    'training_ack:manage': true,
    'safety:manage': true,
    'rnd_portal:access': false,
  },
} as const;

export type AccessMember = {
  id?: string;
  role?: string | null;
  permissions?: RolePermissionMap | Record<string, boolean> | string[] | null;
  customRole?: { permissions?: RolePermissionMap | Record<string, boolean> | string[] | null } | null;
  /** 멤버별 직무 기능 권한(노경 담당·셔틀 게시 등) */
  feature_permissions?: Record<string, boolean> | null;
};

type PermissionSource =
  | RolePermissionMap
  | Record<string, boolean>
  | string[]
  | null
  | undefined;

function collectTruePermissionKeys(
  source: PermissionSource,
  into: Record<string, boolean>
): void {
  if (!source) return;
  if (Array.isArray(source)) {
    for (const k of source) {
      if (typeof k === 'string' && k) into[k] = true;
    }
    return;
  }
  if (typeof source === 'object') {
    for (const [k, v] of Object.entries(source)) {
      if (v === true) into[k] = true;
    }
  }
}

/**
 * 직급 권한·멤버 feature_permissions 중 true 키를 하나로 병합.
 * 게이트·엔진에 넘길 permissions 맵 생성용.
 */
export function mergeManagePermissionFlags(input: {
  permissions?: PermissionSource;
  customRolePermissions?: PermissionSource;
  feature_permissions?: Record<string, boolean> | null | undefined;
}): Record<string, boolean> {
  const result: Record<string, boolean> = {};
  collectTruePermissionKeys(input.permissions, result);
  collectTruePermissionKeys(input.customRolePermissions, result);
  collectTruePermissionKeys(input.feature_permissions ?? null, result);
  if (result['members:manage']) result.members_manage = true;
  if (result.members_manage) result['members:manage'] = true;
  if (result['roles:assign']) result.roles_assign = true;
  if (result.roles_assign) result['roles:assign'] = true;
  if (result.grievances_manage) result['feedbacks:read_all'] = true;
  if (result['feedbacks:read_all']) result.grievances_manage = true;
  if (result['resources:manage']) result.resources_manage = true;
  if (result.resources_manage) result['resources:manage'] = true;
  return result;
}

/** ACTIVE_USER / 세션에서 AccessMember(+병합 permissions) 구성 */
export function buildAccessMemberFromActiveUser(
  active:
    | {
        role?: string | null;
        permissions?: PermissionSource;
        customRole?: { permissions?: PermissionSource } | null;
        feature_permissions?: Record<string, boolean> | null;
      }
    | null
    | undefined
): AccessMember {
  if (!active) return { role: null };
  const merged = mergeManagePermissionFlags({
    permissions: active.permissions,
    customRolePermissions: active.customRole?.permissions,
    feature_permissions: active.feature_permissions,
  });
  return {
    role: active.role ?? null,
    permissions: merged,
    customRole: active.customRole ?? null,
    feature_permissions: active.feature_permissions ?? null,
  };
}

/** 누락 키는 false(또는 EMPTY 기본값)로 채운다. 구버전 및 신규 네임스페이스 호환. */
export function normalizeRolePermissions(value: unknown): RolePermissionMap | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const obj = value as Record<string, unknown>;
  const hasAnyKnown = ROLE_PERMISSION_KEYS.some((key) => typeof obj[key] === 'boolean');
  if (!hasAnyKnown) return null;
  const next = { ...EMPTY_ROLE_PERMISSIONS };
  for (const key of ROLE_PERMISSION_KEYS) {
    if (typeof obj[key] === 'boolean') next[key] = obj[key] as boolean;
  }

  // members:manage <-> members_manage 호환성 동기화
  if (typeof obj['members:manage'] === 'boolean') {
    next['members:manage'] = obj['members:manage'] as boolean;
    if (typeof obj['members_manage'] !== 'boolean') next.members_manage = obj['members:manage'] as boolean;
  } else if (typeof obj['members_manage'] === 'boolean') {
    next.members_manage = obj['members_manage'] as boolean;
    next['members:manage'] = obj['members_manage'] as boolean;
  }

  // roles:assign <-> roles_assign 호환성 동기화
  if (typeof obj['roles:assign'] === 'boolean') {
    next['roles:assign'] = obj['roles:assign'] as boolean;
  } else if (typeof obj['roles_assign'] === 'boolean') {
    next['roles:assign'] = obj['roles_assign'] as boolean;
  }

  if (typeof obj['resources:manage'] === 'boolean') {
    next['resources:manage'] = obj['resources:manage'] as boolean;
    if (typeof obj.resources_manage !== 'boolean') next.resources_manage = obj['resources:manage'] as boolean;
  } else if (typeof obj.resources_manage === 'boolean') {
    next.resources_manage = obj.resources_manage as boolean;
    next['resources:manage'] = obj.resources_manage as boolean;
  }

  if (typeof obj['feedbacks:read_all'] === 'boolean') {
    next['feedbacks:read_all'] = obj['feedbacks:read_all'] as boolean;
    if (typeof obj.grievances_manage !== 'boolean') next.grievances_manage = obj['feedbacks:read_all'] as boolean;
  } else if (typeof obj.grievances_manage === 'boolean') {
    next.grievances_manage = obj.grievances_manage as boolean;
    next['feedbacks:read_all'] = obj.grievances_manage as boolean;
  }

  return next;
}

export function isRolePermissionMap(value: unknown): value is RolePermissionMap {
  return normalizeRolePermissions(value) !== null;
}

/**
 * 호출자의 보유 권한 전체를 key-value 맵으로 반환 (권한 상승 방어 및 검증용)
 */
export function getCallerEffectivePermissions(caller: AccessMember): Record<string, boolean> {
  if (isOmnipotentOrgRole(caller.role)) {
    return Object.fromEntries(ROLE_PERMISSION_KEYS.map((k) => [k, true]));
  }
  return mergeManagePermissionFlags({
    permissions: caller.permissions,
    customRolePermissions: caller.customRole?.permissions,
    feature_permissions: caller.feature_permissions,
  });
}

/**
 * 타 직원의 직급/권한을 부여하거나 회수할 수 있는지 판정.
 * 1. 관리자(admin) -> true (059: owner/director 는 직급·기능 권한으로만)
 * 2. permissions['roles:assign'] 등 위임 플래그 -> true
 * 3. 그 외 일반 직원 -> false
 */
function memberHasPermissionFlag(
  callerMember: AccessMember | { role?: string | null; permissions?: any; customRole?: any } | null | undefined,
  keys: readonly string[],
): boolean {
  if (!callerMember) return false;
  const direct = callerMember.permissions;
  if (direct) {
    if (Array.isArray(direct)) {
      if (keys.some((k) => direct.includes(k))) return true;
    } else if (typeof direct === 'object') {
      const rec = direct as Record<string, unknown>;
      if (keys.some((k) => rec[k] === true)) return true;
    }
  }
  const customRolePerms = callerMember.customRole?.permissions;
  if (customRolePerms) {
    if (Array.isArray(customRolePerms)) {
      if (keys.some((k) => customRolePerms.includes(k))) return true;
    } else if (typeof customRolePerms === 'object') {
      const rec = customRolePerms as Record<string, unknown>;
      if (keys.some((k) => rec[k] === true)) return true;
    }
  }
  return false;
}

export function canManageRoles(callerMember?: AccessMember | { role?: string | null; permissions?: any; customRole?: any } | null): boolean {
  if (!callerMember) return false;
  if (isOmnipotentOrgRole(callerMember.role)) return true;
  return memberHasPermissionFlag(callerMember, ['roles:assign', 'roles_assign', 'roles:manage']);
}

/** 임직원·가입 신청 승인 — 최고관리자 또는 members:manage */
export function canApproveMemberJoins(
  callerMember?: AccessMember | { role?: string | null; permissions?: any; customRole?: any } | null,
): boolean {
  if (!callerMember) return false;
  if (isOmnipotentOrgRole(callerMember.role)) return true;
  return memberHasPermissionFlag(callerMember, ['members:manage', 'members_manage']);
}

/** 조직도(부서 트리·인원 배치) 편집 — 최고관리자/manager 또는 org_structure:manage 위임 */
export function canManageOrgStructure(
  callerMember?: AccessMember | { role?: string | null; permissions?: any; customRole?: any } | null,
): boolean {
  if (!callerMember) return false;
  if (isOmnipotentOrgRole(callerMember.role) || callerMember.role === 'manager') {
    return true;
  }
  return memberHasPermissionFlag(callerMember, ['org_structure:manage']);
}

/**
 * 직급 부여/회수 권한 검증 및 권한 상승(Privilege Escalation) 방어 순수 검증 로직.
 * - 호출자가 관리자(admin)도 아니고 'roles:assign'도 보유하지 않으면 거절
 * - 관리자가 아닌 위임자는 staff 대상만(admin·manager·owner 대상은 관리자만 — 규칙 11, 059)
 * - 관리자가 아닌 위임자가 미보유 권한을 타인에게 부여하려 할 때 예외
 */
export function assertCanAssignOrRevokeRole(
  callerMember: AccessMember,
  targetMember: AccessMember,
  newRolePermissions?: Record<string, boolean> | null
): void {
  if (!canManageRoles(callerMember)) {
    throw new Error('권한이 없습니다: 직급을 부여하거나 회수할 권한이 부여되지 않았습니다.');
  }

  // 059: owner/director 는 일반 멤버 — 관리자(admin)는 직급을 바꿀 수 있고, 위임자는 staff 대상만(규칙 11)
  if (!isOmnipotentOrgRole(callerMember.role) && targetMember.role !== 'staff') {
    throw new Error('권한 상승 방지: 관리자·팀장·대표 등 일반 직원이 아닌 임직원의 직급은 관리자(admin)만 바꿀 수 있습니다.');
  }

  // 권한 상승 방어: 관리자(admin)가 아닌 위임자는 미보유 권한 부여 불가
  if (!isOmnipotentOrgRole(callerMember.role) && newRolePermissions) {
    const callerPerms = getCallerEffectivePermissions(callerMember);
    for (const [key, val] of Object.entries(newRolePermissions)) {
      if (val === true && !callerPerms[key]) {
        throw new Error(`권한 상승 방지: 본인이 보유하지 않은 권한(${key})을 포함한 직급은 부여할 수 없습니다.`);
      }
    }
  }
}

export function canAssignOrRevokeRole(
  callerMember: AccessMember,
  targetMember: AccessMember,
  newRolePermissions?: Record<string, boolean> | null
): boolean {
  try {
    assertCanAssignOrRevokeRole(callerMember, targetMember, newRolePermissions);
    return true;
  } catch {
    return false;
  }
}

/**
 * 호출자가 부여 가능한 직급만 남긴다.
 * - 전권: 전부
 * - 위임(roles:assign): 본인 보유 권한 이내 직급만
 */
export function filterAssignableRolesForCaller<
  T extends { name?: string; permissions?: Record<string, boolean> | null },
>(
  callerMember: AccessMember,
  targetMember: AccessMember,
  roles: readonly T[]
): T[] {
  return roles.filter((role) => {
    // 업무 역할(담당 직무) 명칭은 인사 직급 배정 목록에서 제외
    if (typeof role.name === 'string' && isDutyLikeOrgRoleName(role.name)) return false;
    return canAssignOrRevokeRole(callerMember, targetMember, role.permissions ?? null);
  });
}

/**
 * 타 직원의 직급을 배정/회수할 수 있는지 종합 판정:
 * 1. 호출자가 관리자(admin)면 허용 (059: owner/director 대상도 일반 멤버처럼)
 * 2. 호출자가 roles:assign 위임이면 대상이 staff 일 때만 허용 (규칙 11)
 * 3. 그 외 -> false
 */
export function canManageMemberRoles(
  callerMember?: AccessMember | null,
  targetMember?: AccessMember | null
): boolean {
  if (!callerMember || !targetMember) return false;
  if (isOmnipotentOrgRole(callerMember.role)) return true;
  if (targetMember.role !== 'staff') return false;
  return canManageRoles(callerMember);
}

/**
 * 사업자 소유권 이전 — 제품에서 제거됨. 항상 false.
 */
export function canTransferOwnership(
  _callerMember?: AccessMember | { role?: string | null; permissions?: any; customRole?: any } | null
): boolean {
  return false;
}

/**
 * 사업자 소유권 이전 — 제품에서 제거됨. 항상 거절.
 */
export function assertCanTransferOwnership(
  _callerMember: AccessMember,
  _targetMember: AccessMember
): void {
  throw new Error('사업자 소유권 이전 기능은 제공하지 않습니다.');
}


export function evaluateMemberAccess(
  member: AccessMember,
  targetResource: string,
  action: string
): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;

  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (flags) {
    return flags[targetResource as RolePermissionKey] === true;
  }

  if (targetResource === 'attendance') return true;
  if (
    (targetResource === 'booking' || targetResource === 'passes') &&
    (action === 'list' || action === 'read' || action === 'show')
  ) {
    return true;
  }
  return false;
}

const NAV_RESOURCE: Record<string, RolePermissionKey> = {
  billing: 'billing_invoices',
  schedules: 'booking',
  bookings: 'booking',
  passes: 'passes',
  attendance: 'attendance',
  settings: 'policies',
  fleet: 'booking',
  grievances: 'grievances_manage',
};

export function canManageResourceCatalog(member: AccessMember): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;
  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (!flags) return false;
  return flags.resources_manage || flags['resources:manage'];
}

/** 사내 통근 셔틀 노선·정류장·명부 관리 위임 권한 */
export function canManageShuttleRoutes(member: AccessMember): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;
  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (flags?.['shuttle:manage']) return true;
  const effective = getCallerEffectivePermissions(member);
  return (
    effective['shuttle:manage'] === true ||
    effective['shuttle:routes:manage'] === true ||
    effective['shuttle:dispatch:operate'] === true
  );
}

/** 사내 봉사활동 게시·모집 관리 위임 권한 */
export function canManageVolunteer(member: AccessMember): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;
  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (flags?.['volunteer:manage']) return true;
  const effective = getCallerEffectivePermissions(member);
  return effective['volunteer:manage'] === true;
}

/** 사내 식수인원 조사 설정·전체 현황 위임 권한 */
export function canManageMealSurvey(member: AccessMember): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;
  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (flags?.['meal_survey:manage']) return true;
  const effective = getCallerEffectivePermissions(member);
  return effective['meal_survey:manage'] === true;
}

/** 사무용품 월별 취합 카탈로그·캠페인·취합 위임 권한 */
export function canManageOfficeSupplyRequest(member: AccessMember): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;
  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (flags?.['office_supply_request:manage']) return true;
  const effective = getCallerEffectivePermissions(member);
  return effective['office_supply_request:manage'] === true;
}

/**
 * 교육관리 작성·배정·이수 로그.
 * 별도 담당 권한 없음 — 조직 멤버면 전원 가능.
 */
export function canManageTrainingAck(member: AccessMember): boolean {
  return Boolean(member.role);
}

/** 소모품 안전재고·간이 발주 위임 권한 */
export function canManageSupplyRestock(member: AccessMember): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;
  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (flags?.['supply_restock:manage']) return true;
  const effective = getCallerEffectivePermissions(member);
  return effective['supply_restock:manage'] === true;
}

/**
 * 현장 안전·SOP·위험성평가 관리.
 * 별도 담당 권한 없음 — 조직 멤버면 전원 가능.
 */
export function canManageRiskAssessments(member: AccessMember): boolean {
  return Boolean(member.role);
}

/** 연구소 통합 포털 진입 (과제 조회 view 와 분리) */
export function canAccessRndPortal(member: AccessMember): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;
  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (flags?.['rnd_portal:access']) return true;
  const effective = getCallerEffectivePermissions(member);
  return effective['rnd_portal:access'] === true;
}

export function canReadResearch(member: AccessMember): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;
  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (flags?.['research:read'] || flags?.['research:write'] || flags?.['research:gate:decide']) {
    return true;
  }
  const effective = getCallerEffectivePermissions(member);
  return Boolean(
    effective['research:read'] ||
      effective['research:write'] ||
      effective['research:gate:decide'] ||
      effective['rnd_portal:access']
  );
}

export function canWriteResearch(member: AccessMember): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;
  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (flags?.['research:write']) return true;
  const effective = getCallerEffectivePermissions(member);
  return effective['research:write'] === true;
}

export function canDecideResearchGate(member: AccessMember): boolean {
  if (isOmnipotentOrgRole(member.role)) return true;
  const flags = normalizeRolePermissions(member.customRole?.permissions ?? null);
  if (flags?.['research:gate:decide']) return true;
  const effective = getCallerEffectivePermissions(member);
  return effective['research:gate:decide'] === true;
}

/**
 * 노경 건의 전체 열람·회신 — 기밀함.
 * 관리자(admin)여도 `grievances_manage` / `feedbacks:read_all` 명시 배정만 허용.
 */
export function canReadAllFeedbacks(member: AccessMember): boolean {
  const feature = member.feature_permissions ?? null;
  if (feature?.grievances_manage === true || feature?.['feedbacks:read_all'] === true) {
    return true;
  }
  const rolePerms = normalizeRolePermissions(
    member.permissions ?? member.customRole?.permissions ?? null
  );
  return (
    rolePerms?.grievances_manage === true || rolePerms?.['feedbacks:read_all'] === true
  );
}

export function isNavTabAllowed(tab: string, member: AccessMember): boolean {
  if (tab === 'grievances') {
    // 직원도 본인 건의 탭은 열 수 있음. 전체 함은 화면 내부에서 분기.
    return true;
  }
  const resource = NAV_RESOURCE[tab];
  if (!resource) return true;
  return evaluateMemberAccess(member, resource, 'read');
}

/**
 * 부서 스코프(Department Scope) 격리 순수 필터링 함수
 * 1. 사용자의 소속 부서(memberDepartmentId)가 없거나(null/undefined/공백) 전사 권한인 경우: 전체 항목 반환
 * 2. 사용자의 소속 부서가 특정 부서로 지정된 경우: 해당 부서에 속한 데이터 또는 부서 미지정(공용) 데이터만 반환
 */
export type PermissionEvaluationContext = {
  scopeType?: DepartmentScopeType;
  memberDepartmentId?: string | null;
  memberPath?: string | null;
  resourceDepartmentId?: string | null;
  resourcePath?: string | null;
};

/**
 * 직급 JSONB + 부서 스코프를 함께 평가한다. resource는 RolePermissionKey 또는 NAV 리소스 키.
 */
export function evaluatePermission(
  member: AccessMember,
  resource: string,
  action: string,
  context?: PermissionEvaluationContext,
): boolean {
  const navKey = NAV_RESOURCE[resource];
  const permissionKey = (navKey ?? resource) as RolePermissionKey;
  const allowed = evaluateMemberAccess(member, permissionKey, action);
  if (!allowed) return false;

  const resourceDept = context?.resourceDepartmentId?.trim() || null;
  if (!resourceDept) return true;

  const scope = context?.scopeType ?? 'SELF_ONLY';
  const memberDept = context?.memberDepartmentId?.trim() || null;

  return scopeAllowsResource({
    scopeType: scope,
    memberDepartmentId: memberDept,
    memberPath: context?.memberPath?.trim() || null,
    resourceDepartmentId: resourceDept,
    resourcePath: context?.resourcePath?.trim() || null,
  });
}

export function filterByDepartmentScope<T extends { department_id?: string | null }>(
  items: T[],
  memberDepartmentId?: string | null
): T[] {
  if (!items || !Array.isArray(items)) return [];
  const deptId = memberDepartmentId?.trim();
  if (!deptId) return items;

  return items.filter((item) => {
    const itemDeptId = item.department_id?.trim();
    return !itemDeptId || itemDeptId === deptId;
  });
}

