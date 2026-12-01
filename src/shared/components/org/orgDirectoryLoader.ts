/**
 * 공용 조직 디렉터리 로더 — OrgTreeMemberPicker용
 */
import {
  memberDisplayLabel,
  resolvePrimaryPlacement,
} from '@/core/organizations/orgChartPrimitives';
import { listDynamicRoles } from '@/core/organizations/services/dynamicRoleService';
import { loadOrganizationTree } from '@/core/organizations/services/organizationTreeService';
import type { OrgPickerDepartment, OrgPickerMember } from './orgTreeMemberPickerEngine';

export type OrgDirectory = {
  departments: OrgPickerDepartment[];
  members: OrgPickerMember[];
  /** 부서별 직속 멤버 (겸직 포함 — 배치된 모든 부서에 표시) */
  membersByDepartmentId: Map<string, OrgPickerMember[]>;
};

export async function loadOrgPickerDirectory(organizationId: string): Promise<OrgDirectory> {
  if (!organizationId) {
    return { departments: [], members: [], membersByDepartmentId: new Map() };
  }

  const [{ nodes, members, departmentMembers }, roles] = await Promise.all([
    loadOrganizationTree(organizationId),
    listDynamicRoles(organizationId).catch(() => []),
  ]);
  const deptNameById = new Map(nodes.map((n) => [n.id, n.name] as const));
  const roleNameById = new Map(roles.map((r) => [r.id, r.name] as const));

  const departments: OrgPickerDepartment[] = nodes.map((n) => ({
    id: n.id,
    name: n.name,
    parentId: n.parentId,
    sortOrder: null,
  }));

  const activeMembers = members.filter((m) => m.is_active !== false && Boolean(m.user_id));

  const pickerMembers: OrgPickerMember[] = activeMembers.map((m) => {
    const primary = resolvePrimaryPlacement(m.id, departmentMembers);
    const departmentId = primary?.department_id ?? null;
    const roleName = m.organization_role_id
      ? roleNameById.get(m.organization_role_id) ?? null
      : null;
    return {
      id: m.id,
      displayName: memberDisplayLabel(m),
      roleName,
      loginId: m.login_id ?? m.email ?? null,
      departmentId,
      departmentName: departmentId ? deptNameById.get(departmentId) : undefined,
    };
  });

  const membersByDepartmentId = new Map<string, OrgPickerMember[]>();
  for (const dm of departmentMembers) {
    const member = pickerMembers.find((m) => m.id === dm.member_id);
    if (!member) continue;
    const list = membersByDepartmentId.get(dm.department_id) ?? [];
    if (!list.some((x) => x.id === member.id)) {
      list.push({
        ...member,
        departmentId: dm.department_id,
        departmentName: deptNameById.get(dm.department_id),
      });
      membersByDepartmentId.set(dm.department_id, list);
    }
  }
  for (const list of membersByDepartmentId.values()) {
    list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'ko'));
  }

  return { departments, members: pickerMembers, membersByDepartmentId };
}
