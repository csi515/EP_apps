import type { MboManagementWorkspaceState } from './useMboManagementWorkspaceState';
import type { MboManagementObjectivesDerived } from './useMboManagementObjectivesDerived';
import type { MboManagementDashboardDerived } from './useMboManagementDashboardDerived';
import type { FocusObjectiveOnSchedule } from './useMboManagementScheduleActions';
import { useMboManagementGoalCreateActions } from './useMboManagementGoalCreateActions';
import { useMboManagementGoalLifecycleActions } from './useMboManagementGoalLifecycleActions';

export function useMboManagementGoalActions(
  state: MboManagementWorkspaceState,
  obj: Pick<
    MboManagementObjectivesDerived,
    'objectives' | 'goalActor' | 'existingGoalRefs'
  >,
  dash: Pick<MboManagementDashboardDerived, 'canManagerCreateWhileLocked'>,
  focusObjectiveOnSchedule: FocusObjectiveOnSchedule,
) {
  const create = useMboManagementGoalCreateActions(state, obj, dash, focusObjectiveOnSchedule);
  const lifecycle = useMboManagementGoalLifecycleActions(state, obj);

  return {
    openCreateObjectiveModal: create.openCreateObjectiveModal,
    handleCreateObjective: create.handleCreateObjective,
    createBusy: create.createBusy,
    submitGoalChangeRequest: lifecycle.submitGoalChangeRequest,
    handleTransitionStatus: lifecycle.handleTransitionStatus,
    handleChangeVisibility: lifecycle.handleChangeVisibility,
    handleConfirmSoftDelete: lifecycle.handleConfirmSoftDelete,
  };
}