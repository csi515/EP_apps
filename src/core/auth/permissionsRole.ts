/**
 * 역할 판정 순수 헬퍼 (UI 플러그인·supabase 비의존).
 * getAllowedTabs 등 UX 가드는 여기 결과를 사용한다.
 */
import type { UserRole } from '@/types';

/**
 * 조직 관리자 역할 SoT (오너 결정 · migration 059): **admin 만** 관리자 권한을 가진다.
 * - owner(대표이사 멤버십)·director 는 관리자가 아니다. 권한은 직급(organization_roles)과 개인 기능 권한에서만 나온다.
 * - super_admin: 조직 역할(core.member_role)에는 없는 값이다. 플랫폼 운영자는 로그인 계정 메타데이터
 *   (`isSuperAdmin(user)` · SuperAdminGuard)로 판정되며, 클라이언트 role 문자열로 들어오는 레거시 경로를 위해 여기서도 관리자로 둔다.
 * 서버 SoT: core.is_org_administrator_role(text) / app.is_org_administrator(uuid).
 */
export const ORG_ADMINISTRATOR_ROLES = ['admin', 'super_admin'] as const;

export function isOrgAdministratorRole(role: UserRole | string | null | undefined): boolean {
  return role === 'admin' || role === 'super_admin';
}

/** 관리자(admin) + 부분 운영 위임(manager) — UX 탭 등급용. owner/director 는 포함하지 않는다(059). */
export function isOrgAdmin(role: UserRole | string | null | undefined): boolean {
  return isOrgAdministratorRole(role) || role === 'manager';
}

/**
 * 전권(관리자) 역할 — 모든 기능·직급 위임 플래그를 보유한 것으로 본다.
 * 059부터 isOrgAdministratorRole 과 같다(admin, 레거시 super_admin). owner/director 는 직원과 같다.
 */
export function isOmnipotentOrgRole(role: UserRole | string | null | undefined): boolean {
  return isOrgAdministratorRole(role);
}

/** 조직 대표이사 멤버십(owner/director) — 표시용 구분일 뿐 권한이 없다(059). */
export function isOrgOwner(role: UserRole | string | null | undefined): boolean {
  return role === 'owner' || role === 'director';
}

/** 직원처럼 직급·기능 권한으로 판정되는 역할. owner/director 도 여기에 든다(059). */
export function isStaffRole(role: UserRole | string | null | undefined): boolean {
  return (
    role === 'staff' ||
    role === 'instructor' ||
    role === 'driver' ||
    role === 'worker' ||
    role === 'owner' ||
    role === 'director'
  );
}

export function isDriverRole(role: UserRole | string | null | undefined): boolean {
  return role === 'driver';
}

export function isWorkerRole(role: UserRole | string | null | undefined): boolean {
  return role === 'worker';
}

export function isSuperAdminRole(role: UserRole | string | null | undefined): boolean {
  return role === 'super_admin';
}

export function isParentRole(role: UserRole | string | null | undefined): boolean {
  return role === 'parent' || role === 'guardian';
}

/**
 * UX 탭 권한 등급.
 * customer/member/null/unknown → none (admin 폴백 금지)
 */
export type RoleAccessKind = 'admin' | 'staff' | 'parent' | 'none';

export function resolveRoleAccessKind(
  role: UserRole | string | null | undefined
): RoleAccessKind {
  if (isOrgAdmin(role)) return 'admin';
  if (isStaffRole(role)) return 'staff';
  if (isParentRole(role)) return 'parent';
  return 'none';
}
