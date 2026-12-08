/**
 * 실행: npx tsx src/core/organizations/orgRankRoleGuards.test.ts
 */
import assert from 'node:assert/strict';
import {
  filterHrRankRoles,
  isDutyLikeOrgRoleName,
} from './orgRankRoleGuards';

assert.equal(isDutyLikeOrgRoleName('MBO 승인자'), true);
assert.equal(isDutyLikeOrgRoleName('총무/시설 관리자'), true);
assert.equal(isDutyLikeOrgRoleName('과장'), false);
assert.equal(isDutyLikeOrgRoleName('연구원'), false);
assert.equal(isDutyLikeOrgRoleName(null), false);

const filtered = filterHrRankRoles([
  { id: '1', name: '과장' },
  { id: '2', name: 'MBO 승인자' },
  { id: '3', name: '사원' },
  { id: '4', name: '총무/시설 관리자' },
]);
assert.deepEqual(
  filtered.map((r) => r.name),
  ['과장', '사원'],
);

console.log('orgRankRoleGuards.test.ts: ok');
