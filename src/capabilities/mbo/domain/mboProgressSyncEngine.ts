/**
 * 실행 과제 진척 → 목표 진척 표시 동기화 (순수 함수)
 * DB rollup과 별도로, 목록/모달/요약이 최신 project.progressRate를 즉시 반영하게 한다.
 */
import { calculateWeightedObjectiveProgress } from './mboEngine';

export type ProgressSyncObjective = {
  id: string;
  parentId: string | null;
  progressRate: number;
  weight?: number;
};

export type ProgressSyncProject = {
  objectiveId?: string | null;
  progressRate: number;
};

/** objectiveId → 하위 목표 id 집합 (자기 자신 포함) */
export function collectObjectiveSubtreeIds(
  rootId: string,
  objectives: readonly ProgressSyncObjective[],
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const o of objectives) {
    if (!o.parentId) continue;
    const list = childrenByParent.get(o.parentId) ?? [];
    list.push(o.id);
    childrenByParent.set(o.parentId, list);
  }
  const out = new Set<string>([rootId]);
  const stack = [rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    for (const childId of childrenByParent.get(id) ?? []) {
      if (out.has(childId)) continue;
      out.add(childId);
      stack.push(childId);
    }
  }
  return out;
}

/**
 * 목표별 표시 진척:
 * - 해당 목표 및 하위 목표에 연결된 실행 과제가 있으면 그 가중 평균
 * - 없으면 기존 objective.progressRate
 */
export function resolveObjectiveProgressFromProjects(
  objective: ProgressSyncObjective,
  objectives: readonly ProgressSyncObjective[],
  projects: readonly ProgressSyncProject[],
): number {
  const subtree = collectObjectiveSubtreeIds(objective.id, objectives);
  const linked = projects.filter(
    (p) => p.objectiveId && subtree.has(p.objectiveId),
  );
  if (linked.length === 0) return objective.progressRate;
  return calculateWeightedObjectiveProgress(
    linked.map((p) => ({ weight: 1, progressRate: p.progressRate })),
  );
}

/** 목표 목록에 실행 과제 기반 진척을 덮어쓴 복사본 */
export function applyProjectProgressToObjectives<T extends ProgressSyncObjective>(
  objectives: readonly T[],
  projects: readonly ProgressSyncProject[],
): T[] {
  return objectives.map((o) => ({
    ...o,
    progressRate: resolveObjectiveProgressFromProjects(o, objectives, projects),
  }));
}
