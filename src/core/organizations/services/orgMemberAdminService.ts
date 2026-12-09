import { isLocalAuthEnabled } from '@/core/auth/localAuth/isLocalAuth';
import {
  localDeleteOrgMember,
  localProvisionOrgMember,
  localResetMemberPassword,
  localSetMemberActive,
  type LocalProvisionMemberInput,
} from '@/core/auth/localAuth/localAuthApi';
import { getCoreClient } from '@/lib/supabase';
import {
  resolvePrimaryPlacement,
  type DepartmentPlacementLike,
} from '@/core/organizations/orgChartPrimitives';
import {
  listDynamicRoles,
  listRoleMembers,
  type DynamicMemberRow,
  type DynamicRoleRow,
} from '@/core/organizations/services/dynamicRoleService';
import { loadOrganizationTree } from '@/core/organizations/services/organizationTreeService';
import {
  canAccessCompanyApp,
  describeAppPermissionEffectiveState,
  type AppPermissionEffectiveState,
  type CompanyAppAccessInput,
} from '@/pages/workspace/companyAppAccess';
import {
  listAssignablePublishedApps,
  type PublishedCompanyAppId,
} from '@/pages/workspace/publishedCompanyApps';
import { normalizeRolePermissions } from '@/domain/permissions';

export type AdminMemberDirectoryRow = DynamicMemberRow & {
  roleName: string | null;
  appSummary: {
    granted: number;
    total: number;
    byApp: Array<{ appId: PublishedCompanyAppId; state: AppPermissionEffectiveState }>;
  };
};

export type OrgMembersAdminDirectory = {
  members: AdminMemberDirectoryRow[];
  roles: DynamicRoleRow[];
};

function buildAccessInput(
  member: DynamicMemberRow,
  role: DynamicRoleRow | undefined
): CompanyAppAccessInput {
  return {
    role: member.role,
    customRole: role
      ? {
          permissions: role.permissions,
        }
      : null,
    permissions: normalizeRolePermissions(role?.permissions ?? null),
    feature_permissions: member.feature_permissions ?? null,
  };
}

/** 멤버별 앱 유효 접근 요약 (목록 칩용) */
export function summarizeMemberEffectiveAccess(
  member: DynamicMemberRow,
  role: DynamicRoleRow | undefined
): AdminMemberDirectoryRow['appSummary'] {
  const access = buildAccessInput(member, role);
  const apps = listAssignablePublishedApps().filter((a) => a.id !== 'org_admin');
  const byApp = apps.map((app) => ({
    appId: app.id,
    state: describeAppPermissionEffectiveState(app.id, access),
  }));
  /** 분자: 실효 접근(canAccessCompanyApp) — 시트·Access KPI 와 동일 */
  const granted = apps.filter((app) => canAccessCompanyApp(app.id, access)).length;
  return {
    granted,
    total: apps.length,
    byApp,
  };
}

/** 조직도 주 배치로 멤버 소속 필드를 맞춤 (임직원 목록 ↔ 조직도 일치) */
export function enrichMembersWithOrgTreePlacement(
  members: readonly DynamicMemberRow[],
  nodes: readonly { id: string; name: string; path: string; unitKind?: string | null }[],
  departmentMembers: readonly DepartmentPlacementLike[],
): DynamicMemberRow[] {
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  return members.map((m) => {
    const placement = resolvePrimaryPlacement(m.id, departmentMembers);
    if (!placement) {
      return {
        ...m,
        department_id: m.department_id ?? null,
        department_name: m.department_name ?? null,
        department_path: m.department_path ?? null,
        department_scope_type: m.department_scope_type ?? null,
        department_position_title: m.department_position_title ?? null,
        department_unit_kind: m.department_unit_kind ?? null,
      };
    }
    const node = nodeById.get(placement.department_id);
    return {
      ...m,
      department_id: placement.department_id,
      department_name: node?.name ?? m.department_name ?? null,
      department_path: node?.path ?? m.department_path ?? null,
      department_scope_type: placement.scope_type,
      department_position_title: placement.position_title ?? null,
      department_unit_kind: node?.unitKind ?? null,
    };
  });
}

/**
 * 임직원 관리 허브용 디렉터리 스냅샷.
 * 멤버·직급은 organization_members, 소속은 조직도 department_members 주 배치와 동일 규칙.
 */
export async function loadOrgMembersAdminDirectory(
  organizationId: string
): Promise<OrgMembersAdminDirectory> {
  const [roles, members, tree] = await Promise.all([
    listDynamicRoles(organizationId),
    listRoleMembers(organizationId),
    loadOrganizationTree(organizationId).catch(() => null),
  ]);

  const roleById = new Map(roles.map((r) => [r.id, r]));
  const enriched = enrichMembersWithOrgTreePlacement(
    members,
    tree?.nodes ?? [],
    tree?.departmentMembers ?? [],
  );

  return {
    roles,
    members: enriched.map((m) => {
      const role = m.organization_role_id ? roleById.get(m.organization_role_id) : undefined;
      return {
        ...m,
        roleName: role?.name ?? null,
        appSummary: summarizeMemberEffectiveAccess(m, role),
      };
    }),
  };
}

export type ProvisionOrgMemberInput = {
  organizationId: string;
  loginId: string;
  password: string;
  fullName: string;
  baseRole?: 'staff' | 'manager' | 'admin';
  organizationRoleId?: string | null;
  departmentId?: string | null;
  scopeType?: 'SELF_ONLY' | 'DESCENDANTS' | 'GLOBAL';
};

export async function provisionOrgMember(input: ProvisionOrgMemberInput) {
  if (isLocalAuthEnabled()) {
    const payload: LocalProvisionMemberInput = {
      organizationId: input.organizationId,
      loginId: input.loginId,
      password: input.password,
      fullName: input.fullName,
      baseRole: input.baseRole,
      organizationRoleId: input.organizationRoleId,
      departmentId: input.departmentId,
      scopeType: input.scopeType,
    };
    return localProvisionOrgMember(payload);
  }

  const client = getCoreClient();
  const { data, error } = await (client as any).rpc('admin_provision_member', {
    p_org_id: input.organizationId,
    p_login_id: input.loginId.trim().toLowerCase(),
    p_password: input.password,
    p_full_name: input.fullName.trim(),
    p_base_role: input.baseRole ?? 'staff',
    p_organization_role_id: input.organizationRoleId ?? null,
    p_department_id: input.departmentId ?? null,
    p_scope_type: input.scopeType ?? 'SELF_ONLY',
  });
  if (error) throw new Error(error.message);
  return data as {
    user_id: string;
    member_id: string;
    staff_id: string;
    login_id: string;
    full_name: string | null;
    must_change_password: boolean;
  };
}

export async function resetMemberPassword(
  organizationId: string,
  memberId: string,
  password: string
): Promise<void> {
  if (isLocalAuthEnabled()) {
    await localResetMemberPassword(memberId, password);
    return;
  }
  const client = getCoreClient();
  const { error } = await (client as any).rpc('admin_reset_member_password', {
    p_org_id: organizationId,
    p_member_id: memberId,
    p_new_password: password,
  });
  if (error) throw new Error(error.message);
}

export async function setMemberActive(
  organizationId: string,
  memberId: string,
  isActive: boolean
): Promise<void> {
  if (isLocalAuthEnabled()) {
    await localSetMemberActive(memberId, isActive);
    return;
  }
  const client = getCoreClient();
  const { error } = await (client as any).rpc('admin_deactivate_member', {
    p_org_id: organizationId,
    p_member_id: memberId,
    p_is_active: isActive,
  });
  if (error) throw new Error(error.message);
}

/** 임직원 소프트 삭제 — 목록에서 제거하고 로그인·세션을 끊는다. */
export async function deleteOrgMember(
  organizationId: string,
  memberId: string
): Promise<void> {
  if (isLocalAuthEnabled()) {
    await localDeleteOrgMember(memberId);
    return;
  }
  const client = getCoreClient();
  const { error } = await (client as any).rpc('admin_delete_member', {
    p_org_id: organizationId,
    p_member_id: memberId,
  });
  if (error) throw new Error(error.message);
}

/** 초기 비밀번호 생성 (표시용, 저장은 호출자가 함) */
export function generateInitialPassword(length = 10): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}
