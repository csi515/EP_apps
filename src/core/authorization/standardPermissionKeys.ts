/** `<domain>:<resource>:<action>` 권한 키. */
import { isOrgAdministratorRole } from '@/core/auth/permissionsRole';

export const STANDARD_PERMISSION_KEYS = [
  'mbo:goals:write',
  'mbo:goals:read',
  'mbo:evaluations:approve',
  'mbo:evaluations:read_all',
  'shuttle:manage',
  'shuttle:routes:manage',
  'shuttle:dispatch:operate',
  'shuttle:logs:read',
  'volunteer:manage',
  'meal_survey:manage',
  'office_supply_request:manage',
  'research:read',
  'research:write',
  'research:gate:decide',
  'billing:invoices:read',
  'attendance:records:write',
] as const;

export type StandardPermissionKey = (typeof STANDARD_PERMISSION_KEYS)[number];

const RESOURCE_ACTION: Record<string, Partial<Record<string, StandardPermissionKey>>> = {
  mbo_goals: { write: 'mbo:goals:write', create: 'mbo:goals:write', edit: 'mbo:goals:write', read: 'mbo:goals:read', list: 'mbo:goals:read', show: 'mbo:goals:read' },
  mbo_objectives: { write: 'mbo:goals:write', create: 'mbo:goals:write', edit: 'mbo:goals:write', read: 'mbo:goals:read', list: 'mbo:goals:read', show: 'mbo:goals:read' },
  mbo_projects: { write: 'mbo:goals:write', create: 'mbo:goals:write', edit: 'mbo:goals:write', read: 'mbo:goals:read', list: 'mbo:goals:read', show: 'mbo:goals:read' },
  mbo_progress_logs: { write: 'mbo:goals:write', create: 'mbo:goals:write', edit: 'mbo:goals:write', read: 'mbo:goals:read', list: 'mbo:goals:read', show: 'mbo:goals:read' },
  mbo_evaluations: { approve: 'mbo:evaluations:approve', read_all: 'mbo:evaluations:read_all', list: 'mbo:evaluations:read_all', read: 'mbo:evaluations:read_all', create: 'mbo:evaluations:approve', write: 'mbo:evaluations:approve' },
  shuttle_routes: { manage: 'shuttle:manage', edit: 'shuttle:manage', create: 'shuttle:manage', delete: 'shuttle:manage' },
  shuttle_roster: { manage: 'shuttle:manage', list: 'shuttle:manage', edit: 'shuttle:manage' },
  shuttle_dispatch: { operate: 'shuttle:dispatch:operate', edit: 'shuttle:dispatch:operate' },
  shuttle_logs: { read: 'shuttle:logs:read', list: 'shuttle:logs:read' },
  volunteer_activities: {
    manage: 'volunteer:manage',
    create: 'volunteer:manage',
    edit: 'volunteer:manage',
    delete: 'volunteer:manage',
  },
  volunteer_signups: { manage: 'volunteer:manage', list: 'volunteer:manage' },
  meal_survey_settings: {
    manage: 'meal_survey:manage',
    create: 'meal_survey:manage',
    edit: 'meal_survey:manage',
  },
  meal_survey_overview: {
    manage: 'meal_survey:manage',
    list: 'meal_survey:manage',
    read: 'meal_survey:manage',
  },
  office_supply_catalog: {
    manage: 'office_supply_request:manage',
    create: 'office_supply_request:manage',
    edit: 'office_supply_request:manage',
  },
  office_supply_campaigns: {
    manage: 'office_supply_request:manage',
    create: 'office_supply_request:manage',
    edit: 'office_supply_request:manage',
  },
  office_supply_manage: {
    manage: 'office_supply_request:manage',
    list: 'office_supply_request:manage',
    read: 'office_supply_request:manage',
  },
  research_projects: {
    write: 'research:write',
    create: 'research:write',
    edit: 'research:write',
    read: 'research:read',
    list: 'research:read',
    show: 'research:read',
  },
  research_project_gates: {
    write: 'research:gate:decide',
    approve: 'research:gate:decide',
    edit: 'research:gate:decide',
    read: 'research:read',
    list: 'research:read',
  },
  research_project_deliverables: {
    write: 'research:write',
    create: 'research:write',
    edit: 'research:write',
    read: 'research:read',
    list: 'research:read',
  },
  research_project_links: {
    write: 'research:write',
    create: 'research:write',
    edit: 'research:write',
    delete: 'research:write',
    read: 'research:read',
    list: 'research:read',
  },
  billing_invoices: { read: 'billing:invoices:read', list: 'billing:invoices:read', show: 'billing:invoices:read' },
  attendance_records: { write: 'attendance:records:write', create: 'attendance:records:write', edit: 'attendance:records:write' },
  attendance: { write: 'attendance:records:write', create: 'attendance:records:write' },
};

export function resolveStandardPermissionKey(resource?: string, action?: string): StandardPermissionKey | null {
  if (!resource) return null;
  const table = RESOURCE_ACTION[resource.trim().toLowerCase()];
  if (!table) return null;
  return table[(action || 'list').trim().toLowerCase()] ?? null;
}

export function hasStandardPermission(
  granted: readonly string[] | null | undefined,
  key: StandardPermissionKey,
  role: string | null
): boolean {
  // 관리자(admin)만 전 권한 — owner/director 는 부여된 키로 판정(059)
  if (isOrgAdministratorRole(role)) {
    return true;
  }
  const list = granted ?? [];
  return list.includes(key) || list.includes('*');
}
