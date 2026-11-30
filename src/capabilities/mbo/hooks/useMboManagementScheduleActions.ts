import { useCallback, useRef } from 'react';
import { canEditExecutionProject } from '../domain/mboTwoTierLockEngine';
import { MBO_COPY } from '../ui/mboUiCopy';
import { MboService } from '../services/mboService';
import type { ObjectiveNode } from '../domain/mboObjectiveNode';
import type { MboManagementWorkspaceState } from './useMboManagementWorkspaceState';
import type { MboManagementObjectivesDerived } from './useMboManagementObjectivesDerived';
import { toastError, toastInfo, toastSuccess, toastWarning } from './mboWorkspaceActionHelpers';

export function useMboManagementScheduleActions(
  state: MboManagementWorkspaceState,
  obj: Pick<
    MboManagementObjectivesDerived,
    'portfolioProjects' | 'myMissingMonthlyProjectIds'
  >,
) {
  const portfolioProjects = obj.portfolioProjects;
  const myMissingMonthlyProjectIds = obj.myMissingMonthlyProjectIds;
  const scheduleSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingScheduleRef = useRef<{
    projectId: string;
    range: { startDate: string; targetDate: string };
  } | null>(null);

  const {
    ganttSectionRef,
    setGanttCheckinOnly,
    setContentPanel,
    orgId,
    projectQuery,
    setSelectedObjectiveId,
    setSelectedProjectId,
    setProjectSheetId,
    projectSheetId,
    setMonthlyCheckProjectId,
    setMonthlyCheckAutoWrite,
    viewerUserId,
  } = state;

  const scrollToSchedule = useCallback(() => {
    window.setTimeout(() => {
      ganttSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  }, [ganttSectionRef]);

  /** 목표 → 일정 패널 (+ 선택적으로 프로젝트 시트/월간 보고) */
  const focusObjectiveOnSchedule = useCallback(
    (opts: {
      objectiveId?: string | null;
      projectId?: string | null;
      openSheet?: boolean;
      openMonthly?: boolean;
      autoWrite?: boolean;
    }) => {
      if (opts.objectiveId) setSelectedObjectiveId(opts.objectiveId);
      if (opts.projectId) {
        setSelectedProjectId(opts.projectId);
        if (opts.openMonthly) {
          setMonthlyCheckAutoWrite(opts.autoWrite !== false);
          setMonthlyCheckProjectId(opts.projectId);
          setProjectSheetId(null);
        } else if (opts.openSheet) {
          setProjectSheetId(opts.projectId);
        }
      }
      setContentPanel('schedule');
      scrollToSchedule();
    },
    [
      setSelectedObjectiveId,
      setSelectedProjectId,
      setMonthlyCheckProjectId,
      setMonthlyCheckAutoWrite,
      setProjectSheetId,
      setContentPanel,
      scrollToSchedule,
    ],
  );

  const resolveProjectIdForObjective = useCallback(
    (objectiveId: string) =>
      portfolioProjects.find((p) => p.objectiveId === objectiveId)?.id ?? null,
    [portfolioProjects],
  );

  const openObjectiveOnSchedule = useCallback(
    (objectiveId: string, opts?: { openSheet?: boolean; openMonthly?: boolean }) => {
      const projectId = resolveProjectIdForObjective(objectiveId);
      focusObjectiveOnSchedule({
        objectiveId,
        projectId,
        openSheet: opts?.openSheet ?? Boolean(projectId),
        openMonthly: opts?.openMonthly,
      });
    },
    [focusObjectiveOnSchedule, resolveProjectIdForObjective],
  );

  const openFirstMissingMonthly = useCallback(() => {
    const firstId = myMissingMonthlyProjectIds[0];
    if (!firstId) {
      setContentPanel('schedule');
      scrollToSchedule();
      toastInfo(MBO_COPY.monthlyReportNoneMine);
      return;
    }
    const proj = portfolioProjects.find((p) => p.id === firstId);
    focusObjectiveOnSchedule({
      objectiveId: proj?.objectiveId,
      projectId: firstId,
      openMonthly: true,
      autoWrite: true,
    });
  }, [
    myMissingMonthlyProjectIds,
    portfolioProjects,
    focusObjectiveOnSchedule,
    setContentPanel,
    scrollToSchedule,
  ]);

  const openNextMissingMonthly = useCallback(
    (afterProjectId: string) => {
      const remaining = myMissingMonthlyProjectIds.filter((id) => id !== afterProjectId);
      const nextId = remaining[0];
      if (!nextId) {
        setMonthlyCheckProjectId(null);
        setMonthlyCheckAutoWrite(false);
        return false;
      }
      const proj = portfolioProjects.find((p) => p.id === nextId);
      setMonthlyCheckAutoWrite(true);
      setSelectedProjectId(nextId);
      if (proj?.objectiveId) setSelectedObjectiveId(proj.objectiveId);
      setMonthlyCheckProjectId(nextId);
      return true;
    },
    [
      myMissingMonthlyProjectIds,
      portfolioProjects,
      setMonthlyCheckProjectId,
      setMonthlyCheckAutoWrite,
      setSelectedProjectId,
      setSelectedObjectiveId,
    ],
  );

  const openProjectFromGantt = useCallback(
    (projectId: string) => {
      const proj = portfolioProjects.find((p) => p.id === projectId);
      setSelectedProjectId(projectId);
      if (proj?.objectiveId) setSelectedObjectiveId(proj.objectiveId);
      setMonthlyCheckProjectId(null);
      setMonthlyCheckAutoWrite(false);
      setProjectSheetId(projectId);
    },
    [
      portfolioProjects,
      setSelectedProjectId,
      setSelectedObjectiveId,
      setMonthlyCheckProjectId,
      setMonthlyCheckAutoWrite,
      setProjectSheetId,
    ],
  );

  const handleDeleteProject = useCallback(
    (projectId: string) => {
      if (!orgId) return;
      const proj = portfolioProjects.find((p) => p.id === projectId);
      if (!proj?.ownerId || proj.ownerId !== viewerUserId) {
        toastWarning(MBO_COPY.scheduleOwnerOnly);
        return;
      }
      void MboService.deleteProject(projectId, orgId)
        .then(() => {
          if (projectSheetId === projectId) setProjectSheetId(null);
          void projectQuery?.refetch?.();
          toastSuccess(MBO_COPY.projectDeleteSuccess);
        })
        .catch((err) => toastError(err, MBO_COPY.projectDeleteFailed));
    },
    [
      orgId,
      portfolioProjects,
      viewerUserId,
      projectSheetId,
      setProjectSheetId,
      projectQuery,
    ],
  );

  const handleManagerCheckinFilter = useCallback(() => {
    setGanttCheckinOnly((on) => !on);
    setContentPanel('schedule');
    ganttSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [setContentPanel, ganttSectionRef, setGanttCheckinOnly]);

  const handleEnsureProjectForObjective = useCallback(
    async (objective: ObjectiveNode) => {
      if (!orgId) return;
      try {
        const project = await MboService.ensureDefaultProject(orgId, {
          id: objective.id,
          title: objective.title,
          owner_id: objective.ownerId ?? null,
          owner_name: objective.ownerName,
          start_date: objective.startDate,
          target_date: objective.targetDate,
        });
        void projectQuery?.refetch?.();
        focusObjectiveOnSchedule({
          objectiveId: objective.id,
          projectId: project.id,
          openSheet: true,
        });
        toastSuccess(MBO_COPY.projectCreatedHint);
      } catch (err) {
        toastError(err, '프로젝트 생성 실패');
      }
    },
    [orgId, projectQuery, focusObjectiveOnSchedule],
  );

  const persistProjectSchedule = useCallback(
    async (projectId: string, range: { startDate: string; targetDate: string }) => {
      if (!orgId) return;
      if (!canEditExecutionProject()) {
        toastWarning(MBO_COPY.lockBlockSchedule);
        return;
      }
      const proj = portfolioProjects.find((p) => p.id === projectId);
      if (!proj?.ownerId || proj.ownerId !== viewerUserId) {
        toastWarning(MBO_COPY.scheduleOwnerOnly);
        return;
      }
      try {
        await MboService.updateProject(projectId, orgId, {
          start_date: range.startDate,
          target_date: range.targetDate,
        });
        void projectQuery?.refetch?.();
        toastSuccess(MBO_COPY.scheduleSaved);
      } catch (err) {
        toastError(err, MBO_COPY.scheduleSaveFailed);
      }
    },
    [orgId, projectQuery, portfolioProjects, viewerUserId],
  );

  /** 간트 드래그용 trailing debounce. 시트 피커는 pointerup 1회라 즉시 저장. */
  const handleProjectScheduleChange = useCallback(
    (projectId: string, range: { startDate: string; targetDate: string }, opts?: { immediate?: boolean }) => {
      const proj = portfolioProjects.find((p) => p.id === projectId);
      if (!proj?.ownerId || proj.ownerId !== viewerUserId) {
        toastWarning(MBO_COPY.scheduleOwnerOnly);
        return;
      }
      if (opts?.immediate) {
        if (scheduleSaveTimerRef.current) {
          clearTimeout(scheduleSaveTimerRef.current);
          scheduleSaveTimerRef.current = null;
        }
        pendingScheduleRef.current = null;
        void persistProjectSchedule(projectId, range);
        return;
      }
      pendingScheduleRef.current = { projectId, range };
      if (scheduleSaveTimerRef.current) clearTimeout(scheduleSaveTimerRef.current);
      scheduleSaveTimerRef.current = setTimeout(() => {
        const pending = pendingScheduleRef.current;
        scheduleSaveTimerRef.current = null;
        pendingScheduleRef.current = null;
        if (pending) void persistProjectSchedule(pending.projectId, pending.range);
      }, 300);
    },
    [portfolioProjects, viewerUserId, persistProjectSchedule],
  );

  return {
    focusObjectiveOnSchedule,
    openObjectiveOnSchedule,
    openFirstMissingMonthly,
    openNextMissingMonthly,
    openProjectFromGantt,
    handleDeleteProject,
    handleManagerCheckinFilter,
    handleEnsureProjectForObjective,
    handleProjectScheduleChange,
  };
}

export type FocusObjectiveOnSchedule = ReturnType<
  typeof useMboManagementScheduleActions
>['focusObjectiveOnSchedule'];