import { useMemo, useCallback } from 'react';
import type { ProjectCategory } from '../domain/projectCategoryEngine';
import { formatPeriodYm, listMissingMonthlyCheckins } from '../domain/mboMonthlyCheckin';
import {
  filterObjectivesForViewer,
  memberMatchesQuery,
} from '../domain/mboVisibilityEngine';
import {
  listCreatableLevels,
  listEligibleParentGoals,
  resolveMaxCreatableLevel,
  validateGoalCreation,
} from '../domain/mboGoalHierarchy';
import type { ProgressLogItem } from '../ui/MboQuarterlyReviewForm';
import type { ObjectiveNode } from '../domain/mboObjectiveNode';
import { applyProjectProgressToObjectives } from '../domain/mboProgressSyncEngine';
import type { MboManagementWorkspaceState } from './useMboManagementWorkspaceState';
import {
  filterPortfolioProjectsForViewer,
  mapLocalObjectiveToNode,
  mapRefineLogRow,
  mapRefineProjectRow,
  mapRefineRowToObjectiveNode,
  toExistingGoalRefs,
} from './mboObjectivesDerivedMappers';

export function useMboManagementObjectivesDerived(state: MboManagementWorkspaceState) {
  const {
    orgMembers,
    newOwnerMemberId,
    refineObjectives,
    localObjectives,
    sharesByObjective,
    listScope,
    viewerUserId,
    viewerMemberId,
    orgScope,
    isOrgAdmin,
    ownerFilterId,
    personQuery,
    selectedMemberUserIds,
    newLevel,
    newParentId,
    newDepartmentId,
    newDept,
    orgDepartments,
    refineLogs,
    projectCategories,
    refineProjects,
    projectSheetId,
    monthlyCheckProjectId,
    setSelectedProjectId,
    setSelectedObjectiveId,
  } = state;

  const rawObjectiveRows: ObjectiveNode[] = useMemo(() => {
    if (refineObjectives && refineObjectives.length > 0) {
      return refineObjectives.map((row: Record<string, unknown>) =>
        mapRefineRowToObjectiveNode(row, sharesByObjective.get(row.id as string) ?? []),
      );
    }
    return localObjectives.map(mapLocalObjectiveToNode);
  }, [refineObjectives, localObjectives, sharesByObjective]);

  const authorDepartmentPathByOwnerId = useCallback(
    (ownerId: string | null | undefined): string | null => {
      if (!ownerId) return null;
      return orgMembers.find((m) => m.userId === ownerId)?.departmentPath ?? null;
    },
    [orgMembers],
  );

  const objectives: ObjectiveNode[] = useMemo(() => {
    let filtered = filterObjectivesForViewer(rawObjectiveRows, {
      scope: listScope,
      currentUserId: viewerUserId,
      currentMemberId: viewerMemberId ?? orgScope?.viewerMemberId,
      isOwnerOrAdmin: isOrgAdmin,
      managedUserIds: orgScope?.managedUserIds,
      viewerLeadDepartmentPath: orgScope?.leadDepartmentPaths[0] ?? null,
      authorDepartmentPathByOwnerId,
      ownerFilterId: ownerFilterId || null,
    });
    const q = personQuery.trim();
    if (q) {
      filtered = filtered.filter((row) => memberMatchesQuery(row.ownerName, q));
    }
    if (selectedMemberUserIds.length > 0) {
      const pick = new Set(selectedMemberUserIds);
      filtered = filtered.filter((row) => row.ownerId && pick.has(row.ownerId));
    }
    return filtered;
  }, [
    rawObjectiveRows,
    listScope,
    viewerUserId,
    viewerMemberId,
    orgScope,
    isOrgAdmin,
    authorDepartmentPathByOwnerId,
    ownerFilterId,
    personQuery,
    selectedMemberUserIds,
  ]);

  const teamObjectivesForManager = useMemo(
    () =>
      filterObjectivesForViewer(rawObjectiveRows, {
        scope: 'team',
        currentUserId: viewerUserId,
        currentMemberId: viewerMemberId ?? orgScope?.viewerMemberId,
        isOwnerOrAdmin: isOrgAdmin,
        managedUserIds: orgScope?.managedUserIds,
        viewerLeadDepartmentPath: orgScope?.leadDepartmentPaths[0] ?? null,
        authorDepartmentPathByOwnerId,
        ownerFilterId: null,
      }),
    [rawObjectiveRows, viewerUserId, viewerMemberId, orgScope, isOrgAdmin, authorDepartmentPathByOwnerId],
  );

  const personFilterOptions = useMemo(() => {
    const q = personQuery.trim();
    let members = orgMembers;
    if (!isOrgAdmin && viewerUserId) {
      members = orgMembers.filter(
        (m) => m.userId === viewerUserId || Boolean(orgScope?.managedUserIds?.has(m.userId)),
      );
    }
    return members.filter((m) => !q || memberMatchesQuery(m.displayName, q));
  }, [orgMembers, personQuery, isOrgAdmin, viewerUserId, orgScope?.managedUserIds]);

  const goalActor = useMemo(
    () =>
      orgScope?.goalActor ?? {
        isTopExecutive: false,
        isUnitLeader: false,
        ledDepartmentIds: [] as string[],
        rankOrder: null,
        roleName: null,
      },
    [orgScope?.goalActor],
  );

  const existingGoalRefs = useMemo(() => toExistingGoalRefs(rawObjectiveRows), [rawObjectiveRows]);

  const creatableLevels = useMemo(() => listCreatableLevels(goalActor), [goalActor]);
  const maxCreatableLevel = useMemo(() => resolveMaxCreatableLevel(goalActor), [goalActor]);

  const ledDepartments = useMemo(() => {
    const ids = new Set(goalActor.ledDepartmentIds);
    return orgDepartments.filter((d) => ids.has(d.id));
  }, [goalActor.ledDepartmentIds, orgDepartments]);

  const departmentOptionsForCreate = useMemo(() => {
    if (goalActor.isTopExecutive) return orgDepartments;
    if (ledDepartments.length > 0) return ledDepartments;
    return orgDepartments;
  }, [goalActor.isTopExecutive, ledDepartments, orgDepartments]);

  const eligibleParents = useMemo(
    () => listEligibleParentGoals(newLevel, existingGoalRefs),
    [newLevel, existingGoalRefs],
  );

  const createOwnerMember = useMemo(
    () => orgMembers.find((m) => m.id === newOwnerMemberId) ?? null,
    [orgMembers, newOwnerMemberId],
  );

  const createGate = useMemo(
    () =>
      validateGoalCreation({
        actor: goalActor,
        request: {
          level: newLevel,
          parentId: newLevel === 'company' ? null : newParentId || null,
          departmentId: createOwnerMember?.departmentId || newDepartmentId || null,
          departmentName: createOwnerMember?.departmentName?.trim() || newDept.trim() || null,
        },
        existing: existingGoalRefs,
      }),
    [goalActor, newLevel, newParentId, newDepartmentId, newDept, existingGoalRefs, createOwnerMember],
  );

  const logs: ProgressLogItem[] = useMemo(() => {
    if (refineLogs && refineLogs.length > 0) {
      return refineLogs.map((row: Record<string, unknown>) => mapRefineLogRow(row));
    }
    return [];
  }, [refineLogs]);

  const categoryById = useMemo(() => {
    const map = new Map<string, ProjectCategory>();
    for (const c of projectCategories) map.set(c.id, c);
    return map;
  }, [projectCategories]);

  const portfolioProjects = useMemo(() => {
    if (refineProjects && refineProjects.length > 0) {
      const mapped = refineProjects.map((row: Record<string, unknown>) =>
        mapRefineProjectRow(row, categoryById),
      );
      return filterPortfolioProjectsForViewer(mapped, {
        isOrgAdmin,
        viewerUserId,
        managedUserIds: orgScope?.managedUserIds,
      });
    }
    return [];
  }, [refineProjects, categoryById, orgScope?.managedUserIds, isOrgAdmin, viewerUserId]);

  const currentPeriodYm = formatPeriodYm();
  const missingMonthlyProjectIds = useMemo(
    () =>
      listMissingMonthlyCheckins(
        portfolioProjects.map((p) => p.id),
        logs.map((l) => ({ projectId: l.projectId, periodYm: l.periodYm })),
        currentPeriodYm,
      ),
    [portfolioProjects, logs, currentPeriodYm],
  );
  const myMissingMonthlyProjectIds = useMemo(
    () =>
      missingMonthlyProjectIds.filter((id) => {
        const p = portfolioProjects.find((row) => row.id === id);
        return Boolean(p?.ownerId && viewerUserId && p.ownerId === viewerUserId);
      }),
    [missingMonthlyProjectIds, portfolioProjects, viewerUserId],
  );

  const sheetProject = useMemo(
    () => portfolioProjects.find((p) => p.id === projectSheetId) ?? null,
    [portfolioProjects, projectSheetId],
  );

  const monthlyCheckProject = useMemo(
    () => portfolioProjects.find((p) => p.id === monthlyCheckProjectId) ?? null,
    [portfolioProjects, monthlyCheckProjectId],
  );

  const linkProjectToObjective = useCallback(
    (id: string) => {
      setSelectedProjectId(id);
      const proj = portfolioProjects.find((p) => p.id === id);
      if (proj?.objectiveId) setSelectedObjectiveId(proj.objectiveId);
    },
    [portfolioProjects, setSelectedProjectId, setSelectedObjectiveId],
  );

  /** 실행 과제 진척을 목표·상위 트리 집계에 즉시 반영 (모달/요약 동기화) */
  const rawObjectiveRowsSynced = useMemo(
    () => applyProjectProgressToObjectives(rawObjectiveRows, portfolioProjects),
    [rawObjectiveRows, portfolioProjects],
  );
  const objectivesSynced = useMemo(
    () => applyProjectProgressToObjectives(objectives, portfolioProjects),
    [objectives, portfolioProjects],
  );
  const teamObjectivesForManagerSynced = useMemo(
    () => applyProjectProgressToObjectives(teamObjectivesForManager, portfolioProjects),
    [teamObjectivesForManager, portfolioProjects],
  );

  return {
    rawObjectiveRows: rawObjectiveRowsSynced,
    objectives: objectivesSynced,
    teamObjectivesForManager: teamObjectivesForManagerSynced,
    goalActor,
    existingGoalRefs,
    creatableLevels,
    maxCreatableLevel,
    ledDepartments,
    departmentOptionsForCreate,
    eligibleParents,
    createGate,
    logs,
    categoryById,
    portfolioProjects,
    currentPeriodYm,
    missingMonthlyProjectIds,
    myMissingMonthlyProjectIds,
    sheetProject,
    monthlyCheckProject,
    linkProjectToObjective,
    personFilterOptions,
  };
}

export type MboManagementObjectivesDerived = ReturnType<typeof useMboManagementObjectivesDerived>;