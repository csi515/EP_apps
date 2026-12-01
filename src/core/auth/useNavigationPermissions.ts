// @ts-nocheck
import { useMemo } from 'react';
import type { IndustryType } from '@/core/industry/types';
import { applyStaffGrantTabs, normalizeStaffGrants } from '@/core/staff/staffGrants';
import { useStorageRefresh } from '@/hooks/useStorageRefresh';
import { StorageService } from '@/services/storage';
import type { AcademySettings } from '@/core/organizations/settingsTypes';
import {
  getAllowedTabs,
  getDefaultTab,
  getUserRoleBadge,
  getUserRoleLabel,
  isParentRole,
  isStaffRole,
} from './permissions';

/** EP_apps: 출결 모듈 제거 — 설정 플래그가 명시적으로 true일 때만 허용 */
function isAttendanceModuleEnabled(
  settings?: AcademySettings | null,
  _industry?: unknown
): boolean {
  return settings?.features?.attendance?.enabled === true;
}

export type NavigationPermissionState = {
  settings: AcademySettings;
  allowedTabs: ReturnType<typeof getAllowedTabs>;
  defaultTab: ReturnType<typeof getDefaultTab>;
  roleLabel: string;
  roleBadge: string;
  attendanceEnabled: boolean;
  isStaff: boolean;
  isParent: boolean;
};

/** UX-only role and navigation data; it does not evaluate data permissions. */
export function useNavigationPermissions(input: {
  role: string | null | undefined;
  staffId: string | null;
  industry: IndustryType;
}): NavigationPermissionState {
  const refreshKey = useStorageRefresh('settings');
  const settings = StorageService.getSettings();
  const staffGrants = useMemo(() => {
    if (!isStaffRole(input.role) || !input.staffId) return null;
    const getTeachers = (StorageService as { getTeachers?: () => Array<{ id?: string; grants?: unknown }> })
      .getTeachers;
    if (typeof getTeachers !== 'function') return null;
    const teacher = getTeachers.call(StorageService).find((item) => item.id === input.staffId);
    return normalizeStaffGrants(teacher?.grants);
  }, [input.role, input.staffId, refreshKey]);
  const isStaff = isStaffRole(input.role);

  const allowedTabs = useMemo(
    () => applyStaffGrantTabs(getAllowedTabs(input.role, input.industry, settings), staffGrants, isStaff),
    // settings is storage-backed; feature changes are represented by refreshKey below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [input.role, input.industry, settings.features?.attendance?.enabled, refreshKey, staffGrants, isStaff]
  );
  const attendanceEnabled = useMemo(
    () => isAttendanceModuleEnabled(settings, input.industry),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [settings.features?.attendance?.enabled, input.industry, refreshKey]
  );

  return {
    settings,
    allowedTabs,
    defaultTab: getDefaultTab(input.role, input.industry),
    roleLabel: getUserRoleLabel(input.role, input.industry),
    roleBadge: getUserRoleBadge(input.role, input.industry),
    attendanceEnabled,
    isStaff,
    isParent: isParentRole(input.role),
  };
}
