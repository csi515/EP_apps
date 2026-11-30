import type { MboManagementWorkspaceState } from './useMboManagementWorkspaceState';
import type { MboManagementObjectivesDerived } from './useMboManagementObjectivesDerived';
import type { MboManagementDashboardDerived } from './useMboManagementDashboardDerived';
import { useMboManagementScheduleActions } from './useMboManagementScheduleActions';
import { useMboManagementGoalActions } from './useMboManagementGoalActions';

export function useMboManagementWorkspaceActions(
  state: MboManagementWorkspaceState,
  obj: MboManagementObjectivesDerived,
  dash: MboManagementDashboardDerived,
) {
  const schedule = useMboManagementScheduleActions(state, obj);
  const goals = useMboManagementGoalActions(state, obj, dash, schedule.focusObjectiveOnSchedule);

  return {
    openCreateObjectiveModal: goals.openCreateObjectiveModal,
    handleManagerCheckinFilter: schedule.handleManagerCheckinFilter,
    handleEnsureProjectForObjective: schedule.handleEnsureProjectForObjective,
    handleProjectScheduleChange: schedule.handleProjectScheduleChange,
    submitGoalChangeRequest: goals.submitGoalChangeRequest,
    handleTransitionStatus: goals.handleTransitionStatus,
    handleCreateObjective: goals.handleCreateObjective,
    handleChangeVisibility: goals.handleChangeVisibility,
    handleConfirmSoftDelete: goals.handleConfirmSoftDelete,
    focusObjectiveOnSchedule: schedule.focusObjectiveOnSchedule,
    openObjectiveOnSchedule: schedule.openObjectiveOnSchedule,
    openFirstMissingMonthly: schedule.openFirstMissingMonthly,
    openNextMissingMonthly: schedule.openNextMissingMonthly,
    openProjectFromGantt: schedule.openProjectFromGantt,
    handleDeleteProject: schedule.handleDeleteProject,
    createBusy: goals.createBusy,
  };
}