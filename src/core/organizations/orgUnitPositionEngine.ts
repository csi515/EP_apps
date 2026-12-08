/**
 * 조직 유형(unit_kind) ↔ 배치 직책(position_title) 매핑.
 * 권한 SoT는 scope_type. 마스터 목록이 있으면 옵션·리더 판정에 사용.
 */
import type { DepartmentScopeType } from '@/core/organizations/departmentScope';

export const ORG_POSITION_MEMBER = '구성원' as const;
export const ORG_POSITION_GLOBAL = '전사 열람' as const;
export const ORG_POSITION_CEO = '대표이사' as const;

export type OrgPositionMasterLike = {
  name: string;
  is_org_leader?: boolean;
  scope_hint?: DepartmentScopeType | string;
};

export const DEFAULT_ORG_POSITION_SEEDS: ReadonlyArray<{
  name: string;
  is_org_leader: boolean;
  scope_hint: DepartmentScopeType;
  sort_order: number;
}> = [
  { name: ORG_POSITION_CEO, is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 10 },
  { name: '센터장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 20 },
  { name: '그룹장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 30 },
  { name: '실장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 40 },
  { name: '부장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 50 },
  { name: '팀장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 60 },
  { name: '파트장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 70 },
  { name: '사무국장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 80 },
  { name: '섹션장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 90 },
  { name: '공장장', is_org_leader: true, scope_hint: 'DESCENDANTS', sort_order: 100 },
  { name: ORG_POSITION_MEMBER, is_org_leader: false, scope_hint: 'SELF_ONLY', sort_order: 200 },
  { name: ORG_POSITION_GLOBAL, is_org_leader: false, scope_hint: 'GLOBAL', sort_order: 210 },
];

/** @deprecated 마스터 시드와 동일 — 하위 호환 */
export const ORG_LEADER_POSITIONS = DEFAULT_ORG_POSITION_SEEDS.filter((s) => s.is_org_leader).map(
  (s) => s.name,
);

export type OrgPositionTitle = string;

const UNIT_KIND_TO_LEADER: Record<string, string> = {
  센터: '센터장',
  그룹: '그룹장',
  실: '실장',
  팀: '팀장',
  파트: '파트장',
  부: '부장',
  사무국: '사무국장',
  섹션: '섹션장',
  공장: '공장장',
  회사: ORG_POSITION_CEO,
};

function normalizeUnitKind(unitKind: string | null | undefined): string {
  return (unitKind ?? '').trim();
}

function findMaster(
  masters: readonly OrgPositionMasterLike[] | null | undefined,
  title: string,
): OrgPositionMasterLike | undefined {
  const t = title.trim();
  return masters?.find((m) => m.name.trim() === t);
}

/** 조직 유형 → 기본 조직장 직책 이름 */
export function defaultLeaderPositionForUnitKind(unitKind: string | null | undefined): string {
  const kind = normalizeUnitKind(unitKind);
  if (!kind) return ORG_POSITION_CEO;
  return UNIT_KIND_TO_LEADER[kind] ?? `${kind}장`;
}

export function defaultPositionTitleForUnitKind(
  unitKind: string | null | undefined,
  isLeader: boolean,
): string {
  if (!isLeader) return ORG_POSITION_MEMBER;
  return defaultLeaderPositionForUnitKind(unitKind);
}

export function isOrgLeaderPosition(
  title: string | null | undefined,
  masters?: readonly OrgPositionMasterLike[] | null,
): boolean {
  const t = (title ?? '').trim();
  if (!t || t === ORG_POSITION_MEMBER || t === ORG_POSITION_GLOBAL) return false;
  const master = findMaster(masters, t);
  if (master) {
    if (master.scope_hint === 'DESCENDANTS') return true;
    if (master.scope_hint === 'SELF_ONLY' || master.scope_hint === 'GLOBAL') return false;
    return Boolean(master.is_org_leader);
  }
  return t.endsWith('장') || t === ORG_POSITION_CEO;
}

export function scopeTypeForPosition(
  title: string | null | undefined,
  masters?: readonly OrgPositionMasterLike[] | null,
): DepartmentScopeType {
  const t = (title ?? '').trim();
  const master = findMaster(masters, t);
  if (master?.scope_hint === 'GLOBAL' || master?.scope_hint === 'DESCENDANTS' || master?.scope_hint === 'SELF_ONLY') {
    return master.scope_hint;
  }
  if (t === ORG_POSITION_GLOBAL) return 'GLOBAL';
  if (isOrgLeaderPosition(t, masters)) return 'DESCENDANTS';
  return 'SELF_ONLY';
}

/** 표시용 직책: 저장값 우선, 없으면 scope+unitKind 파생 */
export function resolveDisplayPositionTitle(input: {
  unitKind?: string | null;
  scopeType?: DepartmentScopeType | string | null;
  positionTitle?: string | null;
}): string {
  const stored = (input.positionTitle ?? '').trim();
  if (stored) return stored;
  const scope = input.scopeType ?? 'SELF_ONLY';
  if (scope === 'GLOBAL') return ORG_POSITION_GLOBAL;
  if (scope === 'DESCENDANTS') {
    return defaultLeaderPositionForUnitKind(input.unitKind);
  }
  return ORG_POSITION_MEMBER;
}

/**
 * 보드·모달 직책 옵션.
 * masters가 있으면 마스터 이름 목록(단위 기본 조직장을 앞으로).
 */
export function listPositionOptionsForUnit(
  unitKind: string | null | undefined,
  masters?: readonly OrgPositionMasterLike[] | null,
): string[] {
  const leader = defaultLeaderPositionForUnitKind(unitKind);
  if (masters && masters.length > 0) {
    const names = masters.map((m) => m.name.trim()).filter(Boolean);
    const rest = names.filter((n) => n !== leader);
    return names.includes(leader) ? [leader, ...rest] : [leader, ...names];
  }
  const opts = [leader, ORG_POSITION_MEMBER, ORG_POSITION_GLOBAL];
  for (const s of DEFAULT_ORG_POSITION_SEEDS) {
    if (!opts.includes(s.name)) opts.push(s.name);
  }
  return opts;
}

/** 멤버 목록용: 구성원은 생략 */
export function formatMemberListPositionBadge(title: string | null | undefined): string | null {
  const t = (title ?? '').trim();
  if (!t || t === ORG_POSITION_MEMBER) return null;
  return t;
}

/** 부서 경로 빵부스러기: 상위 · … · 말단 */
export function formatDepartmentBreadcrumb(
  departmentId: string | null | undefined,
  nodes: readonly { id: string; name: string; parentId: string | null }[],
  separator = ' · ',
): string {
  if (!departmentId) return '';
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const chain: string[] = [];
  let cur: string | null = departmentId;
  const guard = new Set<string>();
  while (cur && !guard.has(cur)) {
    guard.add(cur);
    const node = byId.get(cur);
    if (!node) break;
    chain.unshift(node.name);
    cur = node.parentId;
  }
  return chain.join(separator);
}
