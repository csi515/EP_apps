/**
 * 조직도 멤버 피커 순수 엔진 — 깊이 제한 없는 트리 체크/검색/indeterminate
 */

export type OrgPickerDepartment = {
  id: string;
  name: string;
  parentId: string | null;
  sortOrder?: number | null;
};

export type OrgPickerMember = {
  id: string;
  displayName: string;
  /** 직책(역할명) */
  roleName?: string | null;
  /** 사번/계정 ID */
  loginId?: string | null;
  departmentId?: string | null;
  departmentName?: string | null;
};

export type DeptCheckState = 'checked' | 'unchecked' | 'indeterminate';

/** parentId → 정렬된 자식 부서 */
export function buildChildrenMap(
  departments: readonly OrgPickerDepartment[],
): Map<string | null, OrgPickerDepartment[]> {
  const map = new Map<string | null, OrgPickerDepartment[]>();
  for (const d of departments) {
    const key = d.parentId;
    const list = map.get(key) ?? [];
    list.push(d);
    map.set(key, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => {
      const ao = a.sortOrder ?? null;
      const bo = b.sortOrder ?? null;
      if (ao != null && bo != null && ao !== bo) return ao - bo;
      if (ao != null && bo == null) return -1;
      if (ao == null && bo != null) return 1;
      return a.name.localeCompare(b.name, 'ko');
    });
  }
  return map;
}

/** 부서 → 직속+하위 부서에 배치된 멤버 id (중복 제거) */
export function collectDescendantMemberIds(
  deptId: string,
  childrenMap: Map<string | null, OrgPickerDepartment[]>,
  membersByDept: Map<string, OrgPickerMember[]>,
): string[] {
  const out = new Set<string>();
  const walk = (id: string) => {
    for (const m of membersByDept.get(id) ?? []) {
      out.add(m.id);
    }
    for (const child of childrenMap.get(id) ?? []) {
      walk(child.id);
    }
  };
  walk(deptId);
  return [...out];
}

export function buildMembersByDept(
  members: readonly OrgPickerMember[],
): Map<string, OrgPickerMember[]> {
  const map = new Map<string, OrgPickerMember[]>();
  for (const m of members) {
    if (!m.departmentId) continue;
    const list = map.get(m.departmentId) ?? [];
    list.push(m);
    map.set(m.departmentId, list);
  }
  for (const list of map.values()) {
    list.sort((a, b) => a.displayName.localeCompare(b.displayName, 'ko'));
  }
  return map;
}

export function computeDeptCheckState(
  deptId: string,
  selectedIds: ReadonlySet<string>,
  childrenMap: Map<string | null, OrgPickerDepartment[]>,
  membersByDept: Map<string, OrgPickerMember[]>,
): DeptCheckState {
  const ids = collectDescendantMemberIds(deptId, childrenMap, membersByDept);
  if (ids.length === 0) return 'unchecked';
  let selected = 0;
  for (const id of ids) {
    if (selectedIds.has(id)) selected += 1;
  }
  if (selected === 0) return 'unchecked';
  if (selected === ids.length) return 'checked';
  return 'indeterminate';
}

export function memberMatchesPickerQuery(
  member: OrgPickerMember,
  query: string,
): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [
    member.displayName,
    member.roleName ?? '',
    member.loginId ?? '',
    member.departmentName ?? '',
  ]
    .join(' ')
    .toLowerCase();
  return hay.includes(q);
}

/** 검색 일치 멤버의 조상 부서 id 집합 (자동 펼침용) */
export function collectAncestorIdsForMatches(
  members: readonly OrgPickerMember[],
  query: string,
  departments: readonly OrgPickerDepartment[],
): Set<string> {
  const parentById = new Map(departments.map((d) => [d.id, d.parentId]));
  const expand = new Set<string>();
  for (const m of members) {
    if (!memberMatchesPickerQuery(m, query)) continue;
    let cur = m.departmentId ?? null;
    while (cur) {
      expand.add(cur);
      cur = parentById.get(cur) ?? null;
    }
  }
  return expand;
}

/** 가나다순 플랫 리스트 */
export function sortMembersByName(members: readonly OrgPickerMember[]): OrgPickerMember[] {
  return [...members].sort((a, b) => a.displayName.localeCompare(b.displayName, 'ko'));
}

/** 부서 토글: 자손 멤버 전부 선택/해제 (lockedIds는 유지) */
export function toggleDeptSelection(
  deptId: string,
  currentlyChecked: boolean,
  selectedIds: readonly string[],
  childrenMap: Map<string | null, OrgPickerDepartment[]>,
  membersByDept: Map<string, OrgPickerMember[]>,
  lockedIds: ReadonlySet<string> = new Set(),
): string[] {
  const descendant = collectDescendantMemberIds(deptId, childrenMap, membersByDept);
  const set = new Set(selectedIds);
  if (currentlyChecked) {
    for (const id of descendant) {
      if (!lockedIds.has(id)) set.delete(id);
    }
  } else {
    for (const id of descendant) {
      set.add(id);
    }
  }
  return [...set];
}

/** locked 제외한 신규 선택분만 */
export function filterNewMemberIds(
  selectedIds: readonly string[],
  lockedIds: readonly string[],
): string[] {
  const locked = new Set(lockedIds);
  return selectedIds.filter((id) => !locked.has(id));
}

export function formatMemberRowLabel(member: OrgPickerMember): string {
  const role = member.roleName?.trim() || '—';
  const login = member.loginId?.trim() || member.id.slice(0, 8);
  return `${member.displayName} (${role} / ${login})`;
}
