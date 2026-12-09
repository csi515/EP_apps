/**
 * 조직 직책 마스터 CRUD
 */
import { getCoreClient } from '@/lib/supabase';
import type { DepartmentScopeType } from '@/core/organizations/departmentScope';
import {
  DEFAULT_ORG_POSITION_SEEDS,
  ORG_POSITION_GLOBAL,
  ORG_POSITION_MEMBER,
} from '@/core/organizations/orgUnitPositionEngine';

export type OrganizationPositionRow = {
  id: string;
  organization_id: string;
  name: string;
  is_org_leader: boolean;
  scope_hint: DepartmentScopeType;
  sort_order: number;
};

/** DB/폴백 raw → 직책 행 (scope_hint 정규화 포함) */
export function mapOrganizationPositionRow(raw: Record<string, unknown>): OrganizationPositionRow {
  const hint = String(raw.scope_hint ?? 'SELF_ONLY');
  const scope_hint: DepartmentScopeType =
    hint === 'DESCENDANTS' || hint === 'GLOBAL' || hint === 'SELF_ONLY'
      ? hint
      : raw.is_org_leader
        ? 'DESCENDANTS'
        : 'SELF_ONLY';
  return {
    id: String(raw.id),
    organization_id: String(raw.organization_id),
    name: String(raw.name ?? '').trim(),
    is_org_leader: Boolean(raw.is_org_leader),
    scope_hint,
    sort_order: Number(raw.sort_order ?? 100),
  };
}

/** 시드 기본값으로 인메모리 폴백 (테이블 미적용 DB) */
export function buildDefaultPositionRows(organizationId: string): OrganizationPositionRow[] {
  return DEFAULT_ORG_POSITION_SEEDS.map((s, i) => ({
    id: `seed-${organizationId}-${i}`,
    organization_id: organizationId,
    name: s.name,
    is_org_leader: s.is_org_leader,
    scope_hint: s.scope_hint,
    sort_order: s.sort_order,
  }));
}

export async function listOrganizationPositions(
  organizationId: string,
): Promise<OrganizationPositionRow[]> {
  const client = getCoreClient();
  const { data, error } = await client
    .from('organization_position_titles' as never)
    .select('id,organization_id,name,is_org_leader,scope_hint,sort_order')
    .eq('organization_id', organizationId)
    .order('sort_order', { ascending: true });
  if (error) {
    if (
      error.message.includes('does not exist') ||
      error.message.includes('schema cache') ||
      error.code === '42P01'
    ) {
      return buildDefaultPositionRows(organizationId);
    }
    throw new Error(error.message);
  }
  const rows = ((data ?? []) as unknown as Record<string, unknown>[]).map(
    mapOrganizationPositionRow,
  );
  if (rows.length === 0) {
    await ensureDefaultOrganizationPositions(organizationId);
    const again = await client
      .from('organization_position_titles' as never)
      .select('id,organization_id,name,is_org_leader,scope_hint,sort_order')
      .eq('organization_id', organizationId)
      .order('sort_order', { ascending: true });
    if (!again.error && again.data?.length) {
      return (again.data as unknown as Record<string, unknown>[]).map(
        mapOrganizationPositionRow,
      );
    }
    return buildDefaultPositionRows(organizationId);
  }
  return rows;
}

export async function ensureDefaultOrganizationPositions(organizationId: string): Promise<void> {
  const client = getCoreClient();
  const payload = DEFAULT_ORG_POSITION_SEEDS.map((s) => ({
    organization_id: organizationId,
    name: s.name,
    is_org_leader: s.is_org_leader,
    scope_hint: s.scope_hint,
    sort_order: s.sort_order,
  }));
  await client.from('organization_position_titles' as never).upsert(payload as never, {
    onConflict: 'organization_id,name',
    ignoreDuplicates: true,
  } as never);
}

/** 저장 payload 파생 (DB 호출 전 검증·정규화) */
export function buildOrganizationPositionSaveFields(input: {
  name: string;
  isOrgLeader: boolean;
  scopeHint?: DepartmentScopeType;
  sortOrder?: number;
}): {
  name: string;
  scope_hint: DepartmentScopeType;
  is_org_leader: boolean;
  sort_order: number;
} {
  const name = input.name.trim();
  if (!name) throw new Error('직책명을 입력해 주세요.');
  const scope_hint: DepartmentScopeType =
    input.scopeHint ??
    (name === ORG_POSITION_GLOBAL
      ? 'GLOBAL'
      : input.isOrgLeader
        ? 'DESCENDANTS'
        : 'SELF_ONLY');
  const is_org_leader = scope_hint === 'DESCENDANTS' ? true : input.isOrgLeader;
  return {
    name,
    scope_hint,
    is_org_leader: scope_hint === 'DESCENDANTS' || is_org_leader,
    sort_order: input.sortOrder ?? (name === ORG_POSITION_MEMBER ? 200 : 100),
  };
}

/** seed-* 가상 id는 update 금지 → insert */
export function shouldInsertOrganizationPosition(id?: string | null): boolean {
  return !id || String(id).startsWith('seed-');
}

export async function saveOrganizationPosition(input: {
  organizationId: string;
  id?: string | null;
  name: string;
  isOrgLeader: boolean;
  scopeHint?: DepartmentScopeType;
  sortOrder?: number;
}): Promise<OrganizationPositionRow> {
  const fields = buildOrganizationPositionSaveFields(input);
  const client = getCoreClient();
  const row = {
    organization_id: input.organizationId,
    ...fields,
    updated_at: new Date().toISOString(),
  };
  if (!shouldInsertOrganizationPosition(input.id)) {
    const { data, error } = await client
      .from('organization_position_titles' as never)
      .update(row as never)
      .eq('id', input.id as string)
      .eq('organization_id', input.organizationId)
      .select('id,organization_id,name,is_org_leader,scope_hint,sort_order')
      .single();
    if (error) throw new Error(error.message);
    return mapOrganizationPositionRow(data as unknown as Record<string, unknown>);
  }
  const { data, error } = await client
    .from('organization_position_titles' as never)
    .insert(row as never)
    .select('id,organization_id,name,is_org_leader,scope_hint,sort_order')
    .single();
  if (error) throw new Error(error.message);
  return mapOrganizationPositionRow(data as unknown as Record<string, unknown>);
}

export async function deleteOrganizationPosition(
  organizationId: string,
  positionId: string,
): Promise<void> {
  if (positionId.startsWith('seed-')) {
    throw new Error('기본 직책은 DB에 저장된 뒤 삭제할 수 있습니다. 마이그레이션을 적용해 주세요.');
  }
  const client = getCoreClient();
  const { error } = await client
    .from('organization_position_titles' as never)
    .delete()
    .eq('id', positionId)
    .eq('organization_id', organizationId);
  if (error) throw new Error(error.message);
}

export function scopeTypeFromPositionRow(
  row: Pick<OrganizationPositionRow, 'name' | 'is_org_leader' | 'scope_hint'> | null | undefined,
  fallbackTitle?: string | null,
): DepartmentScopeType {
  if (row?.scope_hint) return row.scope_hint;
  const name = (row?.name ?? fallbackTitle ?? '').trim();
  if (name === ORG_POSITION_GLOBAL) return 'GLOBAL';
  if (row?.is_org_leader) return 'DESCENDANTS';
  return 'SELF_ONLY';
}
