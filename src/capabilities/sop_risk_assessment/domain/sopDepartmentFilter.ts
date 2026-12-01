import { readDocumentBody } from './sopStepDocument';

export type SopDepartmentOption = {
  id: string;
  name: string;
  code: string | null;
};

export type SopDepartmentFilter = 'all' | 'unassigned' | string;

export type RiskAssessmentDeptFields = {
  department_id?: string | null;
  snapshot_payload?: unknown;
};

/** 조직 부서 코드가 없으면 이름/ID 끝자리로 채번용 코드 생성 */
export function deriveDepartmentCode(input: {
  code?: string | null;
  name: string;
  id?: string;
}): string {
  const raw = (input.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (raw) return raw.slice(0, 8);
  const fromName = input.name
    .normalize('NFKD')
    .replace(/[^\w]/g, '')
    .toUpperCase()
    .slice(0, 4);
  if (fromName.length >= 2) return fromName;
  // 한글 부서명처럼 영문 코드가 없을 때 UUID 끝자리로 구분 (시드: …501/502/503)
  const fromId = (input.id ?? '').replace(/-/g, '').toUpperCase().slice(-4);
  return fromId || 'GEN';
}

/**
 * 부서 목록에서 채번 코드가 겹치지 않게 할당한다.
 * 같은 기본 코드가 나오면 2, 3… 접미사를 붙인다.
 */
export function allocateUniqueDepartmentCodes(
  departments: readonly SopDepartmentOption[]
): Map<string, string> {
  const used = new Map<string, number>();
  const result = new Map<string, string>();
  for (const dept of departments) {
    const base = deriveDepartmentCode(dept);
    const count = used.get(base) ?? 0;
    used.set(base, count + 1);
    const code = count === 0 ? base : `${base.slice(0, 6)}${count + 1}`;
    result.set(dept.id, code);
  }
  return result;
}

export function resolveAssessmentDepartmentId(
  doc: RiskAssessmentDeptFields,
  departments: readonly SopDepartmentOption[]
): string | null {
  if (doc.department_id) return doc.department_id;
  const body = readDocumentBody(doc.snapshot_payload);
  const code = body.deptCode.trim().toUpperCase();
  const byCode = departments.find(
    (d) => deriveDepartmentCode(d).toUpperCase() === code || (d.code ?? '').toUpperCase() === code
  );
  if (byCode) return byCode.id;
  const name = body.deptName.trim();
  if (name) {
    const byName = departments.find((d) => d.name.trim() === name);
    if (byName) return byName.id;
  }
  return null;
}

export function filterAssessmentsByDepartment<T extends RiskAssessmentDeptFields>(
  docs: readonly T[],
  departments: readonly SopDepartmentOption[],
  filter: SopDepartmentFilter
): T[] {
  if (filter === 'all') return [...docs];
  return docs.filter((doc) => {
    const deptId = resolveAssessmentDepartmentId(doc, departments);
    if (filter === 'unassigned') return deptId == null;
    return deptId === filter;
  });
}

export function countAssessmentsByDepartment(
  docs: readonly RiskAssessmentDeptFields[],
  departments: readonly SopDepartmentOption[]
): { all: number; unassigned: number; byId: Record<string, number> } {
  const byId: Record<string, number> = {};
  let unassigned = 0;
  for (const doc of docs) {
    const deptId = resolveAssessmentDepartmentId(doc, departments);
    if (!deptId) {
      unassigned += 1;
      continue;
    }
    byId[deptId] = (byId[deptId] ?? 0) + 1;
  }
  return { all: docs.length, unassigned, byId };
}
