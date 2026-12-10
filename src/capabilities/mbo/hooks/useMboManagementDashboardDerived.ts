import { useMemo, useCallback } from 'react';
import { validateMboObjectiveWeights } from '../domain/mboEngine';
import {
  buildTeamMemberChips,
  computeManagerKpis,
} from '../domain/mboManagerDashboardEngine';
import { buildHierarchyGanttRows } from '../domain/mboGanttHierarchyEngine';
import {
  canCreateMboGoalNow,
  canManageMboGoalRecord,
  canWriteMboGoal,
  type MboGoalActor,
} from '../domain/mboGoalPermissions';
import { buildPersonObjectiveBuckets } from '../domain/mboTeamBoardEngine';
import {
  buildOrgAlignedObjectiveTree,
  listUpstreamVisibleGoals,
  resolveAlignmentContext,
  type OrgAlignedObjective,
} from '../domain/mboOrgAlignedTreeEngine';
import {
  filterObjectivesForViewer,
} from '../domain/mboVisibilityEngine';
import type { MboManagementWorkspaceState } from './useMboManagementWorkspaceState';
import type { MboManagementObjectivesDerived } from './useMboManagementObjectivesDerived';

function toAligned(o: {
  id: string;
  parentId: string | null;
  level: OrgAlignedObjective['level'];
  title: string;
  ownerId?: string | null;
  ownerName: string;
  departmentName?: string | null;
  departmentId?: string | null;
  progressRate: number;
  weight: number;
  status: string;
}): OrgAlignedObjective {
  return {
    id: o.id,
    parentId: o.parentId,
    level: o.level,
    title: o.title,
    ownerId: o.ownerId ?? null,
    ownerName: o.ownerName,
    departmentName: o.departmentName,
    departmentId: o.departmentId,
    progressRate: o.progressRate,
    weight: o.weight,
    status: o.status,
  };
}

export function useMboManagementDashboardDerived(
  state: MboManagementWorkspaceState,
  obj: MboManagementObjectivesDerived,
) {
  const objectives = obj.objectives;
  const teamObjectivesForManager = obj.teamObjectivesForManager;
  const portfolioProjects = obj.portfolioProjects;
  const missingMonthlyProjectIds = obj.missingMonthlyProjectIds;
  const myMissingMonthlyProjectIds = obj.myMissingMonthlyProjectIds;
  const {
    goalsLocked,
    orgScope,
    isOrgAdmin,
    isManager,
    hasGoalsWrite,
    viewerContext,
    viewerUserId,
    viewerMemberId,
    ownerFilterId,
    selectedMemberUserIds,
    ganttCheckinOnly,
    orgMembers,
    listScope,
    dashboardView,
  } = state;
  const rawObjectiveRows = obj.rawObjectiveRows;
  const teamBoardBuckets = useMemo(
    () =>
      buildPersonObjectiveBuckets(
        objectives.map((o) => ({
          id: o.id,
          parentId: o.parentId,
          level: o.level,
          ownerId: o.ownerId ?? null,
          ownerName: o.ownerName,
          title: o.title,
          status: o.status,
          startDate: o.startDate,
          targetDate: o.targetDate,
          weight: o.weight,
          progressRate: o.progressRate,
          departmentName: o.departmentName,
        })),
        {
          viewerUserId,
          ownerFilterUserId: ownerFilterId || null,
        },
      ),
    [objectives, viewerUserId, ownerFilterId],
  );

  const hubSummary = useMemo(() => {
    const mine = objectives.filter((o) => o.ownerId === viewerUserId);
    const team = objectives.filter((o) => o.ownerId !== viewerUserId);
    const teamAvg =
      team.length === 0
        ? 0
        : Math.round(team.reduce((s, o) => s + o.progressRate, 0) / team.length);
    const mineAvg =
      mine.length === 0
        ? 0
        : Math.round(mine.reduce((s, o) => s + o.progressRate, 0) / mine.length);
    return {
      mineCount: mine.length,
      teamCount: team.length,
      mineAvg,
      teamAvg,
      missingMonthly: myMissingMonthlyProjectIds.length,
    };
  }, [objectives, viewerUserId, myMissingMonthlyProjectIds.length]);

  const teamUserIds = useMemo(() => {
    const ids = new Set<string>();
    (orgScope?.managedUserIds ?? []).forEach((id) => {
      if (id) ids.add(id);
    });
    if (ids.size === 0 && isManager) {
      teamObjectivesForManager.forEach((o) => {
        if (o.ownerId) ids.add(o.ownerId);
      });
    }
    return [...ids];
  }, [orgScope?.managedUserIds, isManager, teamObjectivesForManager]);

  const managerObjectiveRefs = useMemo(
    () =>
      teamObjectivesForManager.map((o) => ({
        id: o.id,
        ownerId: o.ownerId,
        ownerName: o.ownerName,
        title: o.title,
        status: o.status,
        weight: o.weight,
        progressRate: o.progressRate,
        startDate: o.startDate,
        targetDate: o.targetDate,
      })),
    [teamObjectivesForManager],
  );

  /** 팀 운영 보기: 팀 전체 KPI / 내 목표 보기: 현재 listScope(objectives) 기준 */
  const managerKpis = useMemo(() => {
    const refs =
      dashboardView === 'mine' || listScope === 'mine'
        ? objectives.map((o) => ({
            id: o.id,
            ownerId: o.ownerId,
            ownerName: o.ownerName,
            title: o.title,
            status: o.status,
            weight: o.weight,
            progressRate: o.progressRate,
            startDate: o.startDate,
            targetDate: o.targetDate,
          }))
        : managerObjectiveRefs;
    const scopedTeamIds =
      dashboardView === 'mine' || listScope === 'mine'
        ? viewerUserId
          ? [viewerUserId]
          : []
        : teamUserIds;
    return computeManagerKpis(refs, portfolioProjects, {
      viewerUserId,
      teamUserIds: scopedTeamIds,
      missingMonthlyProjectIds:
        dashboardView === 'mine' || listScope === 'mine'
          ? myMissingMonthlyProjectIds
          : missingMonthlyProjectIds,
    });
  }, [
    dashboardView,
    listScope,
    objectives,
    managerObjectiveRefs,
    portfolioProjects,
    viewerUserId,
    teamUserIds,
    missingMonthlyProjectIds,
    myMissingMonthlyProjectIds,
  ]);

  const teamMemberChips = useMemo(
    () =>
      buildTeamMemberChips(
        managerObjectiveRefs,
        portfolioProjects,
        orgMembers.map((m) => ({ userId: m.userId, displayName: m.displayName })),
        { viewerUserId, teamUserIds, missingMonthlyProjectIds },
      ),
    [managerObjectiveRefs, portfolioProjects, orgMembers, viewerUserId, teamUserIds, missingMonthlyProjectIds],
  );

  // 서버 core.can_write_mbo_goal / can_manage_mbo_goal_record 와 같은 판정 (잠금 우회는 없음 — D3·D8)
  const mboWriteActor = useMemo<MboGoalActor>(
    () => ({
      viewerUserId,
      isAdmin: isOrgAdmin,
      hasGoalsWrite,
      managesUser: (userId: string) => orgScope?.managedUserIds.has(userId) ?? false,
    }),
    [viewerUserId, isOrgAdmin, hasGoalsWrite, orgScope],
  );
  const canWriteGoal = useCallback(
    (ownerId: string | null | undefined) => canWriteMboGoal(mboWriteActor, ownerId),
    [mboWriteActor],
  );
  const canManageGoalRecord = useCallback(
    (ownerId: string | null | undefined) => canManageMboGoalRecord(mboWriteActor, ownerId),
    [mboWriteActor],
  );

  // D11: 잠금 중 등록 = admin/owner · 조직장. 서버 판정(can_create_goal_now)이 있으면 그것을 쓴다.
  const canManagerCreateWhileLocked =
    viewerContext?.canCreateGoalNow ??
    canCreateMboGoalNow({
      goalsLocked,
      isAdmin: isOrgAdmin,
      isOrgHead: orgScope?.isSubtreeManager === true,
    });

  const hierarchyGanttRows = useMemo(() => {
    let rows = buildHierarchyGanttRows(
      objectives.map((o) => ({
        id: o.id,
        title: o.title,
        ownerId: o.ownerId,
        ownerName: o.ownerName,
        status: o.status,
        startDate: o.startDate,
        targetDate: o.targetDate,
        progressRate: o.progressRate,
        weight: o.weight,
      })),
      portfolioProjects,
      {
        ownerUserIds: selectedMemberUserIds.length > 0 ? selectedMemberUserIds : undefined,
      },
    );
    if (ganttCheckinOnly) {
      const missing = new Set(missingMonthlyProjectIds);
      rows = rows.filter((r) => r.kind === 'objective' || missing.has(r.id));
    }
    return rows;
  }, [
    objectives,
    portfolioProjects,
    selectedMemberUserIds,
    ganttCheckinOnly,
    missingMonthlyProjectIds,
  ]);

  const weightValidation = useMemo(() => {
    // 비중 합 검증은 개인 KPI만 (조직·전사 목표와 섞으면 리더 소유 시 이중 합산됨)
    const owned = ownerFilterId
      ? objectives.filter((o) => o.ownerId === ownerFilterId)
      : objectives.filter((o) => o.ownerId === viewerUserId);
    return validateMboObjectiveWeights(owned.filter((o) => o.level === 'individual'));
  }, [objectives, ownerFilterId, viewerUserId]);

  const viewerMember = useMemo(
    () => orgMembers.find((m) => m.userId === viewerUserId) ?? null,
    [orgMembers, viewerUserId]
  );

  /**
   * 정렬 스트립용 — 현재 listScope와 동일 필터.
   * 상위 연계(upstream) 안내는 별도로 visible 전체도 유지한다.
   */
  const scopedAlignedObjectives = useMemo(() => {
    const rows = filterObjectivesForViewer(rawObjectiveRows, {
      scope: listScope,
      currentUserId: viewerUserId,
      currentMemberId: viewerMemberId ?? orgScope?.viewerMemberId,
      isOwnerOrAdmin: isOrgAdmin,
      managedUserIds: orgScope?.managedUserIds,
      viewerLeadDepartmentPath: orgScope?.leadDepartmentPaths[0] ?? null,
      authorDepartmentPathByOwnerId: (ownerId) =>
        orgMembers.find((m) => m.userId === ownerId)?.departmentPath ?? null,
      ownerFilterId: null,
    });
    return rows.map(toAligned);
  }, [
    rawObjectiveRows,
    listScope,
    viewerUserId,
    viewerMemberId,
    orgScope,
    isOrgAdmin,
    orgMembers,
  ]);

  const visibleAlignedObjectives = useMemo(() => {
    if (listScope === 'visible') return scopedAlignedObjectives;
    const rows = filterObjectivesForViewer(rawObjectiveRows, {
      scope: 'visible',
      currentUserId: viewerUserId,
      currentMemberId: viewerMemberId ?? orgScope?.viewerMemberId,
      isOwnerOrAdmin: isOrgAdmin,
      managedUserIds: orgScope?.managedUserIds,
      viewerLeadDepartmentPath: orgScope?.leadDepartmentPaths[0] ?? null,
      authorDepartmentPathByOwnerId: (ownerId) =>
        orgMembers.find((m) => m.userId === ownerId)?.departmentPath ?? null,
      ownerFilterId: null,
    });
    return rows.map(toAligned);
  }, [
    listScope,
    scopedAlignedObjectives,
    rawObjectiveRows,
    viewerUserId,
    viewerMemberId,
    orgScope,
    isOrgAdmin,
    orgMembers,
  ]);

  const alignmentContext = useMemo(
    () =>
      resolveAlignmentContext({
        visibleObjectives: scopedAlignedObjectives,
        viewerUserId,
        viewerDepartmentId: viewerMember?.departmentId ?? null,
        viewerDepartmentName: viewerMember?.departmentName ?? null,
      }),
    [scopedAlignedObjectives, viewerUserId, viewerMember]
  );

  const orgAlignedRows = useMemo(
    () => buildOrgAlignedObjectiveTree(objectives.map(toAligned)),
    [objectives]
  );

  const upstreamGoals = useMemo(
    () =>
      listUpstreamVisibleGoals({
        visibleObjectives: visibleAlignedObjectives,
        managedUserIds: [...(orgScope?.managedUserIds ?? [])],
        viewerUserId,
      }),
    [visibleAlignedObjectives, orgScope?.managedUserIds, viewerUserId]
  );

  const hasUpstreamPublicGoals = useMemo(
    () =>
      visibleAlignedObjectives.some(
        (o) => o.level === 'company' || o.level === 'department'
      ),
    [visibleAlignedObjectives]
  );

  return {
    teamBoardBuckets,
    teamUserIds,
    managerObjectiveRefs,
    managerKpis,
    teamMemberChips,
    canWriteGoal,
    canManageGoalRecord,
    canManagerCreateWhileLocked,
    hierarchyGanttRows,
    hubSummary,
    weightValidation,
    alignmentContext,
    orgAlignedRows,
    upstreamGoals,
    hasUpstreamPublicGoals,
  };
}

export type MboManagementDashboardDerived = ReturnType<typeof useMboManagementDashboardDerived>;
