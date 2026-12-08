/**
 * 직급 서열(rank_order) 정렬·이동·밴드 normalize.
 * 동일 숫자는 동률(예: 센터장·그룹장)로 취급하며 강제 유니크화하지 않는다.
 */

export type RankOrderRole = {
  id: string;
  name: string;
  rank_order?: number | null;
};

export type RankOrderPatch = { id: string; rankOrder: number };

export type AdjacentRankMoveResult =
  | { kind: 'noop'; reason: 'not_found' | 'edge' | 'peer' }
  | { kind: 'patches'; patches: RankOrderPatch[] };

function orderOf(role: RankOrderRole): number {
  return typeof role.rank_order === 'number' && Number.isFinite(role.rank_order)
    ? role.rank_order
    : Number.MAX_SAFE_INTEGER;
}

/** 작을수록 상위. 동률이면 이름(ko) → id */
export function sortRolesByRankOrder<T extends RankOrderRole>(rows: readonly T[]): T[] {
  return [...rows].sort((a, b) => {
    const ao = orderOf(a);
    const bo = orderOf(b);
    if (ao !== bo) return ao - bo;
    const byName = a.name.localeCompare(b.name, 'ko');
    if (byName !== 0) return byName;
    return a.id.localeCompare(b.id);
  });
}

/** 같은 rank_order 를 가진 id 집합 (동률 밴드) */
export function peerRankOrderIds(rows: readonly RankOrderRole[]): ReadonlySet<string> {
  const counts = new Map<number, number>();
  for (const row of rows) {
    const o = orderOf(row);
    if (o === Number.MAX_SAFE_INTEGER) continue;
    counts.set(o, (counts.get(o) ?? 0) + 1);
  }
  const peers = new Set<string>();
  for (const row of rows) {
    const o = orderOf(row);
    if ((counts.get(o) ?? 0) > 1) peers.add(row.id);
  }
  return peers;
}

/**
 * 인접 ↑↓ 이동 계획.
 * - 이종 서열: 두 행의 rank_order 만 교환
 * - 동률끼리: no-op (이름순 표시 유지)
 * - 동률 밴드 가장자리에서 다른 서열로: 이동 대상만 이웃 order로 합류 (동료 유지)
 */
export function planAdjacentRankMove(
  roles: readonly RankOrderRole[],
  roleId: string,
  direction: -1 | 1,
): AdjacentRankMoveResult {
  const ordered = sortRolesByRankOrder(roles);
  const index = ordered.findIndex((r) => r.id === roleId);
  if (index < 0) return { kind: 'noop', reason: 'not_found' };
  const neighbor = ordered[index + direction];
  if (!neighbor) return { kind: 'noop', reason: 'edge' };

  const moving = ordered[index]!;
  const a = orderOf(moving);
  const b = orderOf(neighbor);

  if (a === b) {
    return { kind: 'noop', reason: 'peer' };
  }

  // 이동 대상이 동률 밴드에 있으면 이웃 order로만 합류 (밴드 동료 유지)
  const peerCount = ordered.filter((r) => orderOf(r) === a).length;
  if (peerCount > 1) {
    return {
      kind: 'patches',
      patches: [{ id: moving.id, rankOrder: b }],
    };
  }

  // 이웃이 동률 밴드면 이동 대상을 그 밴드에 합류
  const neighborPeerCount = ordered.filter((r) => orderOf(r) === b).length;
  if (neighborPeerCount > 1) {
    return {
      kind: 'patches',
      patches: [{ id: moving.id, rankOrder: b }],
    };
  }

  // 단독끼리: 교환
  return {
    kind: 'patches',
    patches: [
      { id: moving.id, rankOrder: b },
      { id: neighbor.id, rankOrder: a },
    ],
  };
}

/**
 * 같은 order 밴드를 유지한 채 밴드에 100, 200, … 부여.
 * (기존 전부 유니크 100/200/… 와 달리 동률을 깨지 않음)
 */
export function planNormalizeRankBands(roles: readonly RankOrderRole[]): RankOrderPatch[] {
  const ordered = sortRolesByRankOrder(roles);
  if (ordered.length === 0) return [];

  const patches: RankOrderPatch[] = [];
  let bandIndex = 0;
  let i = 0;
  while (i < ordered.length) {
    const bandOrder = orderOf(ordered[i]!);
    let j = i + 1;
    while (j < ordered.length && orderOf(ordered[j]!) === bandOrder) j += 1;
    const nextOrder = (bandIndex + 1) * 100;
    for (let k = i; k < j; k += 1) {
      const row = ordered[k]!;
      if (row.rank_order !== nextOrder) {
        patches.push({ id: row.id, rankOrder: nextOrder });
      }
    }
    bandIndex += 1;
    i = j;
  }
  return patches;
}
