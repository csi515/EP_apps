import { getCoreClient } from '@/lib/supabase/client';
import type { OrgMemberOption } from '../domain/sopStepDocument';

function permissionList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === 'string');
  }
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .filter(([, flag]) => flag === true)
      .map(([key]) => key);
  }
  return [];
}

function firstRow<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

type RpcMember = {
  user_id: string;
  role: string;
  full_name: string;
};

/** 조직 구성원 목록 — 실명은 app.users 기준 RPC 우선 */
export async function listOrgMembers(organizationId: string): Promise<OrgMemberOption[]> {
  const client = getCoreClient();

  const rpc = await client.rpc('list_risk_org_members' as never, {
    p_organization_id: organizationId,
  } as never);
  if (!rpc.error && Array.isArray(rpc.data)) {
    const permissionByUser = await loadPermissionByUser(organizationId);
    return (rpc.data as RpcMember[]).map((row) => ({
      userId: String(row.user_id),
      role: String(row.role ?? 'staff'),
      name: String(row.full_name || row.role || '구성원').trim(),
      permissions: permissionByUser.get(String(row.user_id)) ?? [],
    }));
  }

  const joined = await client
    .from('organization_members')
    .select(
      'user_id, role, profiles!organization_members_user_id_fkey(full_name), tenant_roles!organization_members_custom_role_id_fkey(permissions)'
    )
    .eq('organization_id', organizationId)
    .eq('is_active', true);

  if (!joined.error && joined.data) {
    return (joined.data as unknown as Array<Record<string, unknown>>).map((row) => {
      const profile = firstRow(row.profiles as { full_name: string | null } | { full_name: string | null }[] | null);
      const roleRow = firstRow(
        row.tenant_roles as { permissions: unknown } | { permissions: unknown }[] | null
      );
      const userId = String(row.user_id);
      const role = String(row.role ?? 'staff');
      return {
        userId,
        role,
        name: profile?.full_name?.trim() || role,
        permissions: permissionList(roleRow?.permissions),
      };
    });
  }

  const fallback = await client
    .from('organization_members')
    .select('user_id, role')
    .eq('organization_id', organizationId)
    .eq('is_active', true);
  if (fallback.error) throw new Error(fallback.error.message);
  return (fallback.data ?? []).map((row) => ({
    userId: row.user_id,
    role: row.role,
    name: row.role,
    permissions: [],
  }));
}

async function loadPermissionByUser(organizationId: string): Promise<Map<string, string[]>> {
  const client = getCoreClient();
  const { data, error } = await client
    .from('organization_members')
    .select('user_id, tenant_roles!organization_members_custom_role_id_fkey(permissions)')
    .eq('organization_id', organizationId)
    .eq('is_active', true);
  const map = new Map<string, string[]>();
  if (error || !data) return map;
  for (const row of data as unknown as Array<Record<string, unknown>>) {
    const roleRow = firstRow(
      row.tenant_roles as { permissions: unknown } | { permissions: unknown }[] | null
    );
    map.set(String(row.user_id), permissionList(roleRow?.permissions));
  }
  return map;
}
