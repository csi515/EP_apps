import { useMboManagementWorkspaceState } from './useMboManagementWorkspaceState';
import { useMboManagementObjectivesDerived } from './useMboManagementObjectivesDerived';
import { useMboManagementDashboardDerived } from './useMboManagementDashboardDerived';
import { useMboManagementWorkspaceActions } from './useMboManagementWorkspaceActions';
import { useMboEnsureDefaultProject } from './useMboEnsureDefaultProject';

export function useMboManagementWorkspace() {
  const state = useMboManagementWorkspaceState();
  const obj = useMboManagementObjectivesDerived(state);
  const dash = useMboManagementDashboardDerived(state, obj);
  const actions = useMboManagementWorkspaceActions(state, obj, dash);

  const selectedObjective =
    obj.objectives.find((o) => o.id === state.selectedObjectiveId) || obj.objectives[0];
  useMboEnsureDefaultProject({
    orgId: state.orgId,
    selectedObjective,
    portfolioProjects: obj.portfolioProjects,
    projectQuery: state.projectQuery,
    setSelectedProjectId: state.setSelectedProjectId,
  });

  return {
    ...state,
    ...obj,
    ...dash,
    ...actions,
  };
}

export type MboManagementWorkspace = ReturnType<typeof useMboManagementWorkspace>;
