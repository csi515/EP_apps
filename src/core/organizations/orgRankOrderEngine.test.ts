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

function patchMap(result: ReturnType<typeof planAdjacentRankMove>): Record<string, number> {
  assert.equal(result.kind, 'patches');
  if (result.kind !== 'patches') return {};
  return Object.fromEntries(result.patches.map((p) => [p.id, p.rankOrder]));
}

const roles = [
  { id: 'ceo', name: '대표이사', rank_order: 100 },
  { id: 'group', name: '그룹장', rank_order: 300 },
  { id: 'center', name: '센터장', rank_order: 300 },
  { id: 'mgr', name: '과장', rank_order: 400 },
  { id: 'staff', name: '사원', rank_order: 900 },
];

assert.deepEqual(
  sortRolesByRankOrder(roles).map((r) => r.id),
  ['ceo', 'group', 'center', 'mgr', 'staff'],
);

const peers = peerRankOrderIds(roles);
assert.equal(peers.has('group'), true);
assert.equal(peers.has('center'), true);
assert.equal(peers.has('mgr'), false);

// 과장 ↑ → 센터장과 자리 교체 후 전체 100 간격 재부여
{
  const byId = patchMap(planAdjacentRankMove(roles, 'mgr', -1));
  assert.equal(byId.mgr, 300);
  assert.equal(byId.center, 400);
}

// 단독 두 직급: 아래쪽이 최상위로
{
  const byId = patchMap(
    planAdjacentRankMove(
      [
        { id: 'a', name: '차장', rank_order: 200 },
        { id: 'b', name: '과장', rank_order: 400 },
      ],
      'b',
      -1,
    ),
  );
  assert.equal(byId.b, 100);
}

// 동률끼리도 ↑ 로 한 칸 이동
{
  const byId = patchMap(planAdjacentRankMove(roles, 'center', -1));
  assert.equal(byId.center, 200);
}

// 동률 밴드 두 번째 → 최상위
{
  const byId = patchMap(
    planAdjacentRankMove(
      [
        { id: 'ceo', name: '대표이사', rank_order: 100 },
        { id: 'exec', name: '임원', rank_order: 100 },
        { id: 'mgr', name: '부장', rank_order: 200 },
      ],
      'exec',
      -1,
    ),
  );
  // exec 는 이미 100이라 패치에 없을 수 있음 — ceo 가 200으로 밀리면 성공
  assert.equal(byId.ceo, 200);
  assert.equal(byId.exec === undefined || byId.exec === 100, true);
}

// 이미 최상위면 edge
assert.deepEqual(planAdjacentRankMove(roles, 'ceo', -1), {
  kind: 'noop',
  reason: 'edge',
});

// 밴드 normalize
assert.deepEqual(
  [...planNormalizeRankBands([
    { id: 'a', name: 'A', rank_order: 5 },
    { id: 'b', name: 'B', rank_order: 5 },
    { id: 'c', name: 'C', rank_order: 12 },
  ])].sort((x, y) => x.id.localeCompare(y.id)),
  [
    { id: 'a', rankOrder: 100 },
    { id: 'b', rankOrder: 100 },
    { id: 'c', rankOrder: 200 },
  ],
);

console.log('orgRankOrderEngine.test.ts: ok');
