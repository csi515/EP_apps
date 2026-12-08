/**
 * 직급 서열(rank_order) 정렬·이동·밴드 normalize.
 * 동일 숫자는 동률(예: 센터장·그룹장)로 표시하되, ↑↓ 는 목록 위치를 바꾸며
 * 최상위까지 이동할 수 있게 한다.
 */

export type RankOrderRole = {
  id: string;
  name: string;
  rank_order?: number | null;
};

export type RankOrderPatch = { id: string; rankOrder: number };

export type AdjacentRankMoveResult =
  | { kind: 'noop'; reason: 'not_found' | 'edge' }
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
 * 표시 목록에서 이웃과 자리를 바꾼 뒤 (i+1)*100 으로 재부여한다.
 * → 동률이어도 한 칸씩 이동·최상위 도달이 가능하다.
 */
export function planAdjacentRankMove(
  roles: readonly RankOrderRole[],
  roleId: string,
  direction: -1 | 1,
): AdjacentRankMoveResult {
  const ordered = sortRolesByRankOrder(roles);
  const index = ordered.findIndex((r) => r.id === roleId);
  if (index < 0) return { kind: 'noop', reason: 'not_found' };
  const swapIndex = index + direction;
  if (swapIndex < 0 || swapIndex >= ordered.length) {
    return { kind: 'noop', reason: 'edge' };
  }

  const next = [...ordered];
  const moving = next[index]!;
  next[index] = next[swapIndex]!;
  next[swapIndex] = moving;

  const patches: RankOrderPatch[] = [];
  for (let i = 0; i < next.length; i += 1) {
    const row = next[i]!;
    const desired = (i + 1) * 100;
    if (row.rank_order !== desired) {
      patches.push({ id: row.id, rankOrder: desired });
    }
  }
  if (patches.length === 0) return { kind: 'noop', reason: 'edge' };
  return { kind: 'patches', patches };
}

/**
 * 같은 order 밴드를 유지한 채 밴드에 100, 200, … 부여.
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
