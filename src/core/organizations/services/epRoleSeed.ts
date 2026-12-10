/**
 * EP Zero-Setup 직급 → organization_roles 1회 시드.
 * 프리셋 roles.permissions(문자열 토큰)을 RolePermissionMap으로 매핑한다.
 * (Core는 presetRegistry를 import하지 않는다 — 호출측이 presetRoles를 주입)
 */
import {
  EMPTY_ROLE_PERMISSIONS,
  ROLE_PERMISSION_KEYS,
  type RolePermissionMap,
} from '@/domain/permissions';
import { isLocalAuthEnabled } from '@/core/auth/localAuth/isLocalAuth';
import { localReplaceOrgRoles } from '@/core/auth/localAuth/localAuthApi';
import { RECOMMENDED_RANK_TITLES } from '@/core/organizations/poscoOrgTitleRecommendations';
import { listDynamicRoles, saveDynamicRole } from './dynamicRoleService';

export type EpSeedRoleInput = {
  name: string;
  rankOrder: number;
};

export type PresetRoleSeed = {
  name: string;
  rank_order: number;
  permissions: readonly string[];
};

/** 노경 건의함 담당(전체 열람·회신)으로 매핑되는 토큰. create(접수)는 포함하지 않는다. */
export const GRIEVANCE_MANAGE_TOKENS: ReadonlySet<string> = new Set([
  'whistleblower_grievance:manage',
  'whistleblower_grievance:read_all',
  'whistleblower_grievance:*',
  'feedbacks:read_all',
]);

/** 프리셋 Capability 권한 토큰 → RolePermissionMap 키 반영 */
export function mapPresetPermissionTokensToRoleMap(
  tokens: readonly string[]
): RolePermissionMap {
  const next: RolePermissionMap = { ...EMPTY_ROLE_PERMISSIONS };
  const setAll = (value: boolean) => {
    for (const key of ROLE_PERMISSION_KEYS) next[key] = value;
  };

  if (tokens.includes('*')) {
    setAll(true);
    // 소유권 이전은 제품 기능에서 제외
    next['ownership:transfer'] = false;
    return next;
  }

  const hasPrefix = (prefix: string) =>
    tokens.some((t) => t === prefix || t.startsWith(`${prefix}:`) || t === `${prefix}:*`);

  // 예약 이용(book)과 공용자원 카탈로그 관리(resources:*)는 분리한다.
  if (
    tokens.includes('booking:book') ||
    tokens.includes('booking:*') ||
    hasPrefix('booking')
  ) {
    next.booking = true;
  }
  if (hasPrefix('resources') || tokens.includes('booking:*')) {
    next.booking = true;
    next.seat_room = true;
    next.rental_equipment = true;
    next.resources_manage = true;
    next['resources:manage'] = true;
  }

  // research_project:view → 연구 열람만. 연구소 포털은 rnd_portal:access 또는 연구 담당 토큰만.
  if (hasPrefix('research_project')) {
    next['research:read'] = true;
  }
  if (tokens.includes('rnd_portal:access')) {
    next['rnd_portal:access'] = true;
    next['research:read'] = true;
  }
  if (
    tokens.includes('research:write') ||
    tokens.includes('research_project:update') ||
    tokens.includes('research_project:write') ||
    tokens.includes('research_project:*') ||
    tokens.some((t) => /^research_project:(update|manage|write)\b/.test(t))
  ) {
    next['research:write'] = true;
    next['research:read'] = true;
    next['rnd_portal:access'] = true;
  }
  if (
    tokens.includes('research:gate:decide') ||
    tokens.includes('research_project:approve') ||
    tokens.includes('research_project:*') ||
    tokens.some((t) => /^research_project:(approve|manage)\b/.test(t))
  ) {
    next['research:gate:decide'] = true;
    next['research:read'] = true;
    next['rnd_portal:access'] = true;
  }

  // 노경 건의함 담당(전체 열람)은 manage/read_all/* 토큰만. `whistleblower_grievance:create`는 접수 전용이며
  // 담당 권한(grievances_manage)으로 번지면 사원이 모든 건의·작성자를 볼 수 있다(docs/specs/grievances.md 규칙 9).
  if (
    tokens.some((t) => GRIEVANCE_MANAGE_TOKENS.has(t)) ||
    tokens.includes('feedbacks:*')
  ) {
    next.grievances_manage = true;
    next['feedbacks:read_all'] = true;
  }

  if (hasPrefix('shuttle') || hasPrefix('vehicle_shuttle') || hasPrefix('shuttle_dispatch')) {
    next['shuttle:manage'] = true;
  }

  if (hasPrefix('volunteer')) {
    next['volunteer:manage'] = true;
  }

  if (hasPrefix('meal_survey')) {
    next['meal_survey:manage'] = true;
  }

  // training_ack / sop_risk — 조직 멤버 전원 이용(레거시 manage 키 시드하지 않음)

  if (hasPrefix('office_supply')) {
    next['office_supply_request:manage'] = true;
  }

  if (hasPrefix('supply_restock') || hasPrefix('supply')) {
    next['supply_restock:manage'] = true;
  }

  // MBO ACL: mbo:view → goals:read만. evaluations:read_all은 상위 권한만.
  if (
    tokens.includes('mbo:view') ||
    tokens.includes('mbo:goals:read') ||
    tokens.includes('mbo:*') ||
    hasPrefix('mbo')
  ) {
    next['mbo:goals:read'] = true;
  }
  if (
    tokens.includes('mbo:update') ||
    tokens.includes('mbo:goals:write') ||
    tokens.includes('mbo:*') ||
    tokens.some((t) => /^mbo:(update|manage|write)\b/.test(t))
  ) {
    next['mbo:goals:write'] = true;
    next['mbo:goals:read'] = true;
    next['mbo:evaluations:read_all'] = true;
  }
  if (
    tokens.includes('mbo:evaluations:approve') ||
    tokens.includes('mbo:evaluations:read_all') ||
    tokens.includes('mbo:*') ||
    tokens.some((t) => /^mbo:evaluations:(approve|write|read_all)\b/.test(t))
  ) {
    next['mbo:evaluations:approve'] = true;
    next['mbo:evaluations:read_all'] = true;
  }

  // MBO·결재·파이프라인: view/submit만으로는 직급 위임 권한을 주지 않는다.
  // * / update / manage / approve 또는 도메인 전체 와일드카드만 위임 관리로 승격.
  const grantsDelegationAdmin = tokens.some((t) => {
    if (t === 'mbo:*' || t === 'approval_workflow:*' || t === 'task_pipeline:*') return true;
    if (/^(mbo|approval_workflow|task_pipeline):(update|manage|approve)\b/.test(t)) return true;
    if (t === 'task_pipeline:*') return true;
    return false;
  });
  if (grantsDelegationAdmin) {
    next['roles:assign'] = true;
    next['members:manage'] = true;
    next.members_manage = true;
    next['org_structure:manage'] = true;
    next.policies = true;
  }

  if (tokens.includes('org_structure:manage')) {
    next['org_structure:manage'] = true;
  }

  if (tokens.includes('roles:assign') || tokens.includes('members:manage')) {
    next['roles:assign'] = true;
    next['members:manage'] = true;
    next.members_manage = true;
  }

  return next;
}

function matchPresetRole(
  seed: EpSeedRoleInput,
  presetRoles: readonly PresetRoleSeed[],
  index: number
): PresetRoleSeed | null {
  if (presetRoles.length === 0) return null;
  const byName = presetRoles.find(
    (r) =>
      r.name === seed.name ||
      r.name.includes(seed.name) ||
      seed.name.includes(r.name.split(/[/\s]/)[0] ?? '')
  );
  if (byName) return byName;
  if (index < presetRoles.length) return presetRoles[index] ?? null;
  return presetRoles[presetRoles.length - 1] ?? null;
}

/**
 * Zero-Setup 완료 시 organization_roles가 비어 있으면 프리셋·위저드 직급을 1회 시드한다.
 * 이미 직급이 있으면 no-op.
 */
export async function seedEpOrganizationRoles(input: {
  organizationId: string;
  wizardRoles: EpSeedRoleInput[];
  /** 프리셋 roles 시드(호출측 getIndustryPreset에서 주입) */
  presetRoles?: readonly PresetRoleSeed[];
}): Promise<{ seeded: number; skipped: boolean }> {
  const existing = await listDynamicRoles(input.organizationId);
  if (existing.length > 0) {
    return { seeded: 0, skipped: true };
  }

  const presetRoles = input.presetRoles ?? [];

  const sources: EpSeedRoleInput[] =
    input.wizardRoles.length > 0
      ? input.wizardRoles
      : presetRoles.map((r) => ({ name: r.name, rankOrder: r.rank_order }));

  const built: Array<{
    name: string;
    rank_order: number;
    permissions: RolePermissionMap;
  }> = [];

  for (let i = 0; i < sources.length; i++) {
    const seed = sources[i]!;
    const matched = matchPresetRole(seed, presetRoles, i);
    const tokens = matched?.permissions ?? (i === 0 ? (['*'] as const) : (['mbo:view'] as const));
    const permissions = mapPresetPermissionTokensToRoleMap([...tokens]);
    // 최상위 직급은 권한 위임·구성원 관리 포함 (소유권 이전 기능은 제품에서 제외)
    if (i === 0 || tokens.includes('*')) {
      permissions['roles:assign'] = true;
      permissions['members:manage'] = true;
      permissions.members_manage = true;
      permissions['rnd_portal:access'] = true;
      permissions['research:read'] = true;
      permissions['research:write'] = true;
      permissions['research:gate:decide'] = true;
    }
    built.push({
      name: seed.name,
      rank_order: seed.rankOrder || (i + 1) * 100,
      permissions,
    });
  }

  // 사내 PG / 로컬 인증: 일괄 PUT으로 organization_roles 저장
  if (isLocalAuthEnabled()) {
    const result = await localReplaceOrgRoles(
      input.organizationId,
      built.map((r) => ({
        name: r.name,
        rank_order: r.rank_order,
        permissions: r.permissions as Record<string, boolean>,
      })),
      { replace: existing.length === 0 }
    );
    return { seeded: result.seeded, skipped: false };
  }

  let seeded = 0;
  for (const row of built) {
    await saveDynamicRole({
      organizationId: input.organizationId,
      name: row.name,
      permissions: row.permissions,
      rankOrder: row.rank_order,
    });
    seeded += 1;
  }

  return { seeded, skipped: false };
}

/**
 * 추천 직급명 중 아직 없는 것만 추가한다(기존 직급 유지).
 * rank_order는 기존 최대값 뒤로 100 간격.
 */
export async function seedMissingRecommendedRanks(organizationId: string): Promise<{
  seeded: number;
  skippedNames: string[];
}> {
  const existing = await listDynamicRoles(organizationId);
  const existingNames = new Set(existing.map((r) => r.name.trim().toLowerCase()));
  const maxOrder = existing.reduce((max, r) => Math.max(max, r.rank_order ?? 0), 0);
  const skippedNames: string[] = [];
  let seeded = 0;
  let nextOrder = maxOrder + 100;

  for (const title of RECOMMENDED_RANK_TITLES) {
    if (existingNames.has(title.toLowerCase())) {
      skippedNames.push(title);
      continue;
    }
    await saveDynamicRole({
      organizationId,
      name: title,
      permissions: { ...EMPTY_ROLE_PERMISSIONS },
      rankOrder: nextOrder,
    });
    existingNames.add(title.toLowerCase());
    nextOrder += 100;
    seeded += 1;
  }

  return { seeded, skippedNames };
}
