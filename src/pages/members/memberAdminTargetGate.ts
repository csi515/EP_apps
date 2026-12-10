/**
 * 임직원 관리 화면 — 위임자 권한 상승 방지 게이트 (UI).
 * 서버 SoT: migrations/domain/057 (core.member_admin_actor_can_target 등). 규칙: src/domain/memberAdminPrivilege.ts
 */
import {
  allowedProvisionBaseRoles,
  canMemberAdminTarget,
  checkGrantablePermissions,
  isLeaderScope,
  type MemberAdminActor,
  type PermissionRecord,
  type ProvisionBaseRole,
} from '@/domain/memberAdminPrivilege';

type RoleLike = { id: string; permissions?: Record<string, boolean> | null };

type MemberLike = {
  role?: string | null;
  feature_permissions?: Record<string, boolean> | null;
  organization_role_id?: string | null;
  department_scope_type?: string | null;
};

export function buildMemberAdminContext(
  member: MemberLike | null | undefined,
  roles: readonly RoleLike[],
): MemberAdminActor {
  const rolePerms = member?.organization_role_id
    ? roles.find((r) => r.id === member.organization_role_id)?.permissions ?? null
    : null;
  return {
    role: member?.role ?? null,
    featurePermissions: member?.feature_permissions ?? null,
    rolePermissions: rolePerms,
    hasLeaderScope: isLeaderScope(member?.department_scope_type ?? null),
  };
}

/** 로그인 사용자(actor) 컨텍스트: 세션 권한 + 임직원 목록의 본인 행(배치 스코프·직급) */
export function buildCallerMemberAdminContext(input: {
  role: string | null | undefined;
  featurePermissions?: PermissionRecord;
  sessionRolePermissions?: PermissionRecord;
  selfRow?: MemberLike | null;
  roles: readonly RoleLike[];
}): MemberAdminActor {
  const fromRow = buildMemberAdminContext(input.selfRow ?? null, input.roles);
  return {
    role: input.role ?? fromRow.role,
    featurePermissions: fromRow.featurePermissions ?? input.featurePermissions ?? null,
    rolePermissions: fromRow.rolePermissions ?? input.sessionRolePermissions ?? null,
    hasLeaderScope: fromRow.hasLeaderScope,
  };
}

export function canCallerAdminMember(
  actor: MemberAdminActor,
  target: MemberLike,
  roles: readonly RoleLike[],
): boolean {
  return canMemberAdminTarget(actor, buildMemberAdminContext(target, roles));
}

export function provisionBaseRoleOptions(actor: MemberAdminActor): ProvisionBaseRole[] {
  return allowedProvisionBaseRoles(actor.role);
}

/** 발급 모달 직급 목록 — 위임자는 본인 보유 권한 이내 직급만 */
export function filterProvisionableRoles<T extends RoleLike>(
  actor: MemberAdminActor,
  roles: readonly T[],
): T[] {
  return roles.filter((r) => checkGrantablePermissions(actor, r.permissions ?? null).ok);
}
