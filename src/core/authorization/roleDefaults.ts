/**
 * 역할별 기본 permission.
 * is_org_admin / is_org_staff_actor 계약과 맞춘다.
 */
import { isKnownPermission, PERMISSION_KEYS } from './registry';
import type { Permission } from './types';

/** 관리자(admin) + manager — 059부터 owner 는 관리자가 아니다 */
export const ORG_ADMIN_ROLES = ['admin', 'manager'] as const;

/** core.is_org_staff_actor — 현장 업무 역할 */
export const ORG_STAFF_ACTOR_ROLES = [
  'owner',
  'admin',
  'manager',
  'staff',
  'instructor',
] as const;

export const STAFF_LIKE_ROLES = ['staff', 'instructor'] as const;

/** 직원·강사 기본 권한. staff.manage / rooms.manage / finance.read 는 제외. */
export const STAFF_DEFAULT_PERMISSIONS: readonly Permission[] = [
  'customers.read',
  'customers.write',
  'sales.read',
  'sales.create',
  'sales.refund',
  'locations.read',
  'rooms.read',
  'staff.read',
  'reports.read',
];

const STAFF_DEFAULT_SET = new Set<string>(STAFF_DEFAULT_PERMISSIONS);

export function isSuperAdmin(role: string | null | undefined): boolean {
  return role === 'super_admin';
}

/** 대표이사 멤버십(owner/director) — 표시용, 권한 없음(059) */
export function isDirector(role: string | null | undefined): boolean {
  return role === 'director' || role === 'owner';
}

export function isManager(role: string | null | undefined): boolean {
  return role === 'manager';
}

export function isStaff(role: string | null | undefined): boolean {
  return role === 'staff' || role === 'instructor';
}

export function isDriver(role: string | null | undefined): boolean {
  return role === 'driver';
}

export function isWorker(role: string | null | undefined): boolean {
  return role === 'worker';
}

/** isOrgAdmin 과 동일(admin·manager·레거시 super_admin). owner/director 는 직원과 같다(059). */
export function isOrgAdminRole(role: string | null | undefined): boolean {
  return role === 'admin' || role === 'manager' || role === 'super_admin';
}

/** 직급·기능 권한으로 판정되는 역할(owner/director 포함, 059) — isStaffRole 과 동일 */
export function isStaffLikeRole(role: string | null | undefined): boolean {
  return (
    role === 'staff' ||
    role === 'instructor' ||
    role === 'driver' ||
    role === 'worker' ||
    role === 'owner' ||
    role === 'director'
  );
}

export function isOrgStaffActorRole(role: string | null | undefined): boolean {
  return isOrgAdminRole(role) || isStaffLikeRole(role);
}

export function roleHasDefaultPermission(
  role: string | null | undefined,
  permission: string
): boolean {
  if (!isKnownPermission(permission)) return false;
  if (isOrgAdminRole(role)) return true;
  if (isStaffLikeRole(role)) return STAFF_DEFAULT_SET.has(permission);
  return false;
}

export function defaultPermissionsForRole(role: string | null | undefined): readonly Permission[] {
  if (isOrgAdminRole(role)) return PERMISSION_KEYS;
  if (isStaffLikeRole(role)) return STAFF_DEFAULT_PERMISSIONS;
  return [];
}
