import type { MboStatus, MboLevel } from '../domain/mboEngine';
import type { MboVisibilityType } from '../domain/mboVisibilityEngine';
import type { ObjectiveNode } from '../domain/mboObjectiveNode';
import type { PortfolioProject } from '../domain/projectPortfolioEngine';
import type { ProjectCategory } from '../domain/projectCategoryEngine';
import type { ProgressLogItem } from '../ui/MboQuarterlyReviewForm';
import type { ExistingGoalRef } from '../domain/mboGoalHierarchy';

export function mapRefineRowToObjectiveNode(
  row: Record<string, unknown>,
  sharedMemberIds: string[],
): ObjectiveNode {
  return {
    id: row.id as string,
    parentId: row.parent_id as string | null,
    level: row.level as MboLevel,
    departmentName: (row.department_name as string) || '부서',
    departmentId: (row.department_id as string | null) ?? null,
    ownerName: (row.owner_name as string) || '담당자',
    title: row.title as string,
    description: (row.description as string) || '',
    successCriteria: (row.success_criteria as string) || '',
    status: ((row.status as string) || 'draft') as MboStatus,
    startDate: (row.start_date as string) || '2026-01-01',
    targetDate: (row.target_date as string) || '2026-12-31',
    weight: (row.weight as number) ?? 100,
    progressRate: (row.progress_rate as number) ?? 0,
    revision: (row.revision_count as number) ?? (row.revision as number) ?? 1,
    isRevised: Boolean(row.is_revised),
    revisionCount: (row.revision_count as number) ?? (row.revision as number) ?? 1,
    targetValue:
      row.target_value == null || row.target_value === ''
        ? row.weight != null
          ? String(row.weight)
          : null
        : String(row.target_value),
    rejectionReason: row.rejection_reason as string | undefined,
    evaluatorId: (row.evaluator_id as string | null) ?? null,
    ownerId: (row.owner_id as string | null) ?? null,
    visibilityType: ((row.visibility_type as string) || 'PRIVATE') as MboVisibilityType,
    sharedMemberIds,
    deletedAt: (row.deleted_at as string | null) ?? null,
  };
}

export function mapLocalObjectiveToNode(obj: ObjectiveNode): ObjectiveNode {
  return {
    ...obj,
    isRevised: obj.revision > 1,
    revisionCount: obj.revision,
    targetValue: obj.weight != null ? String(obj.weight) : null,
    ownerId: obj.ownerId ?? null,
    visibilityType: obj.visibilityType ?? ('PRIVATE' as MboVisibilityType),
    sharedMemberIds: obj.sharedMemberIds ?? [],
    deletedAt: obj.deletedAt ?? null,
  };
}

export function mapRefineLogRow(row: Record<string, unknown>): ProgressLogItem {
  const createdAt = row.created_at as string | undefined;
  return {
    id: row.id as string,
    projectId: row.project_id as string,
    authorName: (row.author_name as string) || '작성자',
    logDate: (row.log_date as string) || createdAt?.slice(0, 10),
    progressRate: (row.progress_rate as number) ?? 0,
    achievements: (row.achievements as string) || '',
    issuesAndActions: row.issues_and_actions as string | undefined,
    nextSteps: row.next_steps as string | undefined,
    periodYm: (row.period_ym as string) || undefined,
  };
}

export function mapRefineProjectRow(
  row: Record<string, unknown>,
  categoryById: Map<string, ProjectCategory>,
): PortfolioProject {
  const cat = row.category_id ? categoryById.get(row.category_id as string) : undefined;
  return {
    id: row.id as string,
    title: row.title as string,
    ownerId: (row.owner_id as string | null) ?? null,
    ownerName: (row.owner_name as string) || '미지정',
    status: ((row.status as string) || 'draft') as MboStatus,
    startDate: (row.start_date as string) || '2026-01-01',
    targetDate: (row.target_date as string) || '2026-12-31',
    baselineStartDate: (row.baseline_start_date as string) || (row.start_date as string) || '2026-01-01',
    baselineTargetDate:
      (row.baseline_target_date as string) || (row.target_date as string) || '2026-12-31',
    progressRate: (row.progress_rate as number) ?? 0,
    ownerMemo: (row.owner_memo as string | null) ?? null,
    objectiveId: row.objective_id as string,
    evaluationPeriod: row.evaluation_period as string | undefined,
    description: row.description as string | undefined,
    categoryId: (row.category_id as string | null) ?? null,
    categoryLabel: cat?.label ?? null,
    categoryColor: cat?.color ?? null,
  };
}

export type PortfolioVisibilityContext = {
  isOrgAdmin: boolean;
  viewerUserId: string | null;
  /** 조직도 DESCENDANTS 리더 스코프 — 하위 userId 집합 */
  managedUserIds?: ReadonlySet<string>;
};

/**
 * 실행 과제·월간 계획/실적: 본인 + 조직도 하위만 노출.
 * PUBLIC 목표라도 상위자 과제는 보이지 않는다.
 */
export function filterPortfolioProjectsForViewer(
  mapped: PortfolioProject[],
  ctx: PortfolioVisibilityContext,
): PortfolioProject[] {
  if (ctx.isOrgAdmin) return mapped;
  const uid = ctx.viewerUserId;
  if (!uid) return [];
  return mapped.filter((proj) => {
    const ownerId = proj.ownerId;
    if (!ownerId) return false;
    if (ownerId === uid) return true;
    return Boolean(ctx.managedUserIds?.has(ownerId));
  });
}

export function toExistingGoalRefs(rows: ObjectiveNode[]): ExistingGoalRef[] {
  return rows.map((o) => ({
    id: o.id,
    level: o.level,
    parentId: o.parentId,
    deletedAt: o.deletedAt ?? null,
    departmentId: o.departmentId ?? null,
    departmentName: o.departmentName,
  }));
}