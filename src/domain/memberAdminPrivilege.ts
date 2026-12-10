/**
 * 임직원 관리(members:manage / roles:assign) 위임자의 권한 상승 방지 — 순수 규칙.
 *
 * SoT: migrations/domain/057_org_admin_member_privilege_guard.sql
 *   (core.member_admin_actor_can_target / core.member_admin_actor_can_grant_keys)
 * server/local-auth 와 UI 가 같은 규칙을 쓰도록 순수 모듈로 둔다(관리자 판정만 permissionsRole SoT 를 쓴다).
 *
 * 규칙 (059: 관리자 = admin 만)
 * - 관리자(admin, 레거시 super_admin): 제한 없음. owner/director 도 일반 멤버처럼 관리한다.
 *   단, 조직의 마지막 활성 관리자는 강등·비활성·삭제 불가(isLastActiveAdmin).
 * - 위임자(관리자 아님 — owner/director 포함):
 *   1) 대상 기본 역할이 staff 일 때만 (admin·manager·owner·director 금지)
 *   2) 대상의 실효 권한 키(company_app:* 제외)가 위임자 보유 키의 부분집합일 때만
 *   3) 대상이 DESCENDANTS/GLOBAL(조직장) 배치면 위임자도 조직장 배치일 때만
 *   4) 발급 시 기본 역할 staff·SELF_ONLY 만, 직급 권한은 본인 보유 이내만
 */

import { ORG_ADMINISTRATOR_ROLES, isOrgAdministratorRole } from '../core/auth/permissionsRole';

export type PermissionRecord = Record<string, unknown> | null | undefined;

/** 관리자 역할(059) — SoT 는 permissionsRole.ORG_ADMINISTRATOR_ROLES / core.is_org_administrator_role */
export const FULL_MEMBER_ADMIN_ROLES = ORG_ADMINISTRATOR_ROLES;

export function isFullMemberAdminRole(role: string | null | undefined): boolean {
  return isOrgAdministratorRole(role);
}

export const LAST_ADMIN_DENIED =
  '마지막 관리자(admin)는 강등·비활성·삭제할 수 없습니다. 다른 관리자를 먼저 지정하세요.';

/**
 * 잠금 방지(059): 대상이 조직의 마지막 활성 관리자인지.
 * @param activeAdminCount 대상 포함, 조직의 활성·미삭제 admin 수
 */
export function isLastActiveAdmin(
  target: { role?: string | null; isActive?: boolean | null; deleted?: boolean | null },
  activeAdminCount: number,
): boolean {
  if (!isOrgAdministratorRole(target.role)) return false;
  if (target.isActive === false || target.deleted === true) return false;
  return activeAdminCount <= 1;
}

const KEY_ALIASES: Record<string, string> = {
  members_manage: 'members:manage',
  roles_assign: 'roles:assign',
  'roles:manage': 'roles:assign',
  'feedbacks:read_all': 'grievances_manage',
  resources_manage: 'resources:manage',
};

export function normalizePrivilegeKey(key: string): string {
  return KEY_ALIASES[key] ?? key;
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** true 인 권한 키(정규화, company_app:* 제외) */
export function memberPrivilegeKeys(...sources: PermissionRecord[]): Set<string> {
  const out = new Set<string>();
  for (const src of sources) {
    if (!isObjectRecord(src)) continue;
    for (const [key, val] of Object.entries(src)) {
      if (val !== true) continue;
      if (key.startsWith('company_app:')) continue;
      out.add(normalizePrivilegeKey(key));
    }
  }
  return out;
}

export function isLeaderScope(scope: string | null | undefined): boolean {
  return scope === 'DESCENDANTS' || scope === 'GLOBAL';
}

export type MemberAdminActor = {
  role: string | null | undefined;
  featurePermissions?: PermissionRecord;
  rolePermissions?: PermissionRecord;
  /** 본인 부서 배치 중 DESCENDANTS/GLOBAL 존재 여부 */
  hasLeaderScope?: boolean;
};

export type MemberAdminTarget = {
  role: string | null | undefined;
  featurePermissions?: PermissionRecord;
  rolePermissions?: PermissionRecord;
  hasLeaderScope?: boolean;
};

function isSubset(a: Set<string>, b: Set<string>): boolean {
  for (const key of a) if (!b.has(key)) return false;
  return true;
}

export type PrivilegeCheck = { ok: true } | { ok: false; reason: string };

export const PRIVILEGE_DENIED_TARGET =
  '권한 상승 방지: 관리자·팀장 등 본인보다 높거나 다른 권한을 가진 임직원은 전권 관리자만 관리할 수 있습니다.';
export const PRIVILEGE_DENIED_BASE_ROLE =
  '권한 상승 방지: 위임 관리자는 일반 직원(staff) 계정만 발급할 수 있습니다.';
export const PRIVILEGE_DENIED_SCOPE =
  '권한 상승 방지: 위임 관리자는 조직장(하위 부서 관리) 배치로 발급할 수 없습니다.';

export function privilegeDeniedKeyMessage(key: string): string {
  return `권한 상승 방지: 본인이 보유하지 않은 권한(${key})은 부여할 수 없습니다.`;
}

/** 위임자/전권자가 대상 임직원(비번 재설정·활성/비활성·삭제·직급/기능권한 변경)을 다룰 수 있는지 */
export function checkMemberAdminTarget(
  actor: MemberAdminActor,
  target: MemberAdminTarget,
): PrivilegeCheck {
  if (isFullMemberAdminRole(actor.role)) return { ok: true };
  if (target.role !== 'staff') return { ok: false, reason: PRIVILEGE_DENIED_TARGET };
  if (target.hasLeaderScope && !actor.hasLeaderScope) {
    return { ok: false, reason: PRIVILEGE_DENIED_TARGET };
  }
  const actorKeys = memberPrivilegeKeys(actor.featurePermissions, actor.rolePermissions);
  const targetKeys = memberPrivilegeKeys(target.featurePermissions, target.rolePermissions);
  if (!isSubset(targetKeys, actorKeys)) return { ok: false, reason: PRIVILEGE_DENIED_TARGET };
  return { ok: true };
}

export function canMemberAdminTarget(actor: MemberAdminActor, target: MemberAdminTarget): boolean {
  return checkMemberAdminTarget(actor, target).ok;
}

/** 부여하려는 권한 묶음(직급 permissions 또는 단일 기능 키)이 위임자 보유 이내인지 */
export function checkGrantablePermissions(
  actor: MemberAdminActor,
  grant: PermissionRecord,
): PrivilegeCheck {
  if (isFullMemberAdminRole(actor.role)) return { ok: true };
  const actorKeys = memberPrivilegeKeys(actor.featurePermissions, actor.rolePermissions);
  for (const key of memberPrivilegeKeys(grant)) {
    if (!actorKeys.has(key)) return { ok: false, reason: privilegeDeniedKeyMessage(key) };
  }
  return { ok: true };
}

export type ProvisionBaseRole = 'staff' | 'manager' | 'admin';

export function allowedProvisionBaseRoles(actorRole: string | null | undefined): ProvisionBaseRole[] {
  return isFullMemberAdminRole(actorRole) ? ['staff', 'manager', 'admin'] : ['staff'];
}

export function checkProvisionRequest(
  actor: MemberAdminActor,
  req: { baseRole: string; organizationRolePermissions?: PermissionRecord; scopeType?: string | null },
): PrivilegeCheck {
  if (req.baseRole === 'owner' || req.baseRole === 'director') {
    return { ok: false, reason: '대표이사(owner) 역할은 직접 발급할 수 없습니다.' };
  }
  if (isFullMemberAdminRole(actor.role)) return { ok: true };
  if (req.baseRole !== 'staff') return { ok: false, reason: PRIVILEGE_DENIED_BASE_ROLE };
  if (isLeaderScope(req.scopeType ?? 'SELF_ONLY')) return { ok: false, reason: PRIVILEGE_DENIED_SCOPE };
  return checkGrantablePermissions(actor, req.organizationRolePermissions);
}
