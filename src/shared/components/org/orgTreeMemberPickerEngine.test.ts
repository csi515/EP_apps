/**
 * 실행: npx tsx src/shared/components/org/orgTreeMemberPickerEngine.test.ts
 */
import assert from 'node:assert/strict';
import {
  buildChildrenMap,
  buildMembersByDept,
  collectAncestorIdsForMatches,
  collectDescendantMemberIds,
  computeDeptCheckState,
  filterNewMemberIds,
  formatMemberRowLabel,
  toggleDeptSelection,
  type OrgPickerDepartment,
  type OrgPickerMember,
} from './orgTreeMemberPickerEngine';

const depts: OrgPickerDepartment[] = [
  { id: 'd1', name: '생산실', parentId: null },
  { id: 'd2', name: '생산부', parentId: 'd1' },
  { id: 'd3', name: '정제공장', parentId: 'd2' },
];

const members: OrgPickerMember[] = [
  { id: 'm1', displayName: '김준영', roleName: '공장장', loginId: 'aloneandu', departmentId: 'd3', departmentName: '정제공장' },
  { id: 'm2', displayName: '이영희', roleName: '사원', loginId: 'lee', departmentId: 'd3', departmentName: '정제공장' },
  { id: 'm3', displayName: '박철수', roleName: '팀장', loginId: 'park', departmentId: 'd2', departmentName: '생산부' },
];

const children = buildChildrenMap(depts);
const byDept = buildMembersByDept(members);

assert.deepEqual(collectDescendantMemberIds('d1', children, byDept).sort(), ['m1', 'm2', 'm3']);
assert.deepEqual(collectDescendantMemberIds('d3', children, byDept).sort(), ['m1', 'm2']);

assert.equal(computeDeptCheckState('d3', new Set(['m1']), children, byDept), 'indeterminate');
assert.equal(computeDeptCheckState('d3', new Set(['m1', 'm2']), children, byDept), 'checked');
assert.equal(computeDeptCheckState('d1', new Set(['m1', 'm2', 'm3']), children, byDept), 'checked');

const afterSelect = toggleDeptSelection('d3', false, [], children, byDept);
assert.deepEqual(afterSelect.sort(), ['m1', 'm2']);

const afterClear = toggleDeptSelection('d3', true, ['m1', 'm2', 'm3'], children, byDept, new Set(['m1']));
assert.ok(afterClear.includes('m1'));
assert.ok(!afterClear.includes('m2'));
assert.ok(afterClear.includes('m3'));

const ancestors = collectAncestorIdsForMatches(members, '김준영', depts);
assert.ok(ancestors.has('d3'));
assert.ok(ancestors.has('d2'));
assert.ok(ancestors.has('d1'));

assert.deepEqual(filterNewMemberIds(['m1', 'm2', 'm9'], ['m1', 'm2']), ['m9']);
assert.match(formatMemberRowLabel(members[0]), /김준영 \(공장장 \/ aloneandu\)/);

console.log('orgTreeMemberPickerEngine.test.ts: ok');
