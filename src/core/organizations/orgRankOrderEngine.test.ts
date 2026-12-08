/**
 * 실행: npx tsx src/core/organizations/orgRankOrderEngine.test.ts
 */
import assert from 'node:assert/strict';
import {
  peerRankOrderIds,
  planAdjacentRankMove,
  planNormalizeRankBands,
  sortRolesByRankOrder,
} from './orgRankOrderEngine';

const roles = [
  { id: 'ceo', name: '대표이사', rank_order: 100 },
  { id: 'group', name: '그룹장', rank_order: 300 },
  { id: 'center', name: '센터장', rank_order: 300 },
  { id: 'mgr', name: '과장', rank_order: 400 },
  { id: 'staff', name: '사원', rank_order: 900 },
];

const sorted = sortRolesByRankOrder(roles);
assert.deepEqual(
  sorted.map((r) => r.id),
  ['ceo', 'group', 'center', 'mgr', 'staff'],
  '동률은 이름순(그룹장→센터장)',
);

const peers = peerRankOrderIds(roles);
assert.equal(peers.has('group'), true);
assert.equal(peers.has('center'), true);
assert.equal(peers.has('mgr'), false);

// 이종 서열 교환
const swap = planAdjacentRankMove(roles, 'mgr', -1);
assert.equal(swap.kind, 'patches');
if (swap.kind === 'patches') {
  // 센터장(300)과 과장(400) — 센터장은 동률 밴드 → 과장만 300으로 합류하지 않고
  // 인접이 동률 밴드이므로 과장 → 300 합류
  assert.deepEqual(swap.patches, [{ id: 'mgr', rankOrder: 300 }]);
}

const swapSolo = planAdjacentRankMove(
  [
    { id: 'a', name: '차장', rank_order: 200 },
    { id: 'b', name: '과장', rank_order: 400 },
  ],
  'b',
  -1,
);
assert.equal(swapSolo.kind, 'patches');
if (swapSolo.kind === 'patches') {
  assert.deepEqual(
    [...swapSolo.patches].sort((x, y) => x.id.localeCompare(y.id)),
    [
      { id: 'a', rankOrder: 400 },
      { id: 'b', rankOrder: 200 },
    ],
  );
}

// 동률끼리 no-op
const peerMove = planAdjacentRankMove(roles, 'group', 1);
assert.deepEqual(peerMove, { kind: 'noop', reason: 'peer' });

// 동률 밴드 가장자리 → 다른 서열: 이동 대상만, 동료 유지
const edgeOut = planAdjacentRankMove(roles, 'center', 1);
assert.equal(edgeOut.kind, 'patches');
if (edgeOut.kind === 'patches') {
  assert.deepEqual(edgeOut.patches, [{ id: 'center', rankOrder: 400 }]);
  assert.equal(
    roles.find((r) => r.id === 'group')?.rank_order,
    300,
    '동료 그룹장 서열 유지',
  );
}

// 밴드 normalize: 동률 유지 + 100 간격
const messy = [
  { id: 'a', name: 'A', rank_order: 5 },
  { id: 'b', name: 'B', rank_order: 5 },
  { id: 'c', name: 'C', rank_order: 12 },
];
const normalized = planNormalizeRankBands(messy);
assert.deepEqual(
  [...normalized].sort((x, y) => x.id.localeCompare(y.id)),
  [
    { id: 'a', rankOrder: 100 },
    { id: 'b', rankOrder: 100 },
    { id: 'c', rankOrder: 200 },
  ],
);

const already = planNormalizeRankBands([
  { id: 'a', name: 'A', rank_order: 100 },
  { id: 'b', name: 'B', rank_order: 100 },
]);
assert.deepEqual(already, []);

console.log('orgRankOrderEngine.test.ts: ok');
