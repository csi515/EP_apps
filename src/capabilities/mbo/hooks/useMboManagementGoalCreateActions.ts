import { useCallback, useState, type FormEvent } from 'react';
import { MBO_COPY } from '../ui/mboUiCopy';
import { MboService } from '../services/mboService';
import { listEligibleParentGoals, resolveMaxCreatableLevel, validateGoalCreation } from '../domain/mboGoalHierarchy';
import type { MboManagementWorkspaceState } from './useMboManagementWorkspaceState';
import type { MboManagementObjectivesDerived } from './useMboManagementObjectivesDerived';
import type { MboManagementDashboardDerived } from './useMboManagementDashboardDerived';
import type { FocusObjectiveOnSchedule } from './useMboManagementScheduleActions';
import { resolveCreateTargetValue } from '../domain/mboGoalPermissions';
import { mutationErrorHandler, toastError, toastSuccess, toastWarning } from './mboWorkspaceActionHelpers';

export function useMboManagementGoalCreateActions(
  state: MboManagementWorkspaceState,
  obj: Pick<MboManagementObjectivesDerived, 'goalActor' | 'existingGoalRefs'>,
  dash: Pick<MboManagementDashboardDerived, 'canManagerCreateWhileLocked'>,
  focusObjectiveOnSchedule: FocusObjectiveOnSchedule,
) {
  const goalActor = obj.goalActor;
  const existingGoalRefs = obj.existingGoalRefs;
  const canManagerCreateWhileLocked = dash.canManagerCreateWhileLocked;
  const [createBusy, setCreateBusy] = useState(false);

  const {
    goalsLocked,
    viewerMemberId,
    newOwnerMemberId,
    setNewOwnerMemberId,
    selectedObjectiveId,
    orgDepartments,
    orgMembers,
    setNewLevel,
    setNewParentId,
    setNewDepartmentId,
    setNewDept,
    setShowCreateModal,
    orgId,
    projectQuery,
    mutateCreate,
    setSharesByObjective,
    setNewTitle,
    setNewShareMemberIds,
    setNewVisibility,
    objQuery,
    newTitle,
    newLevel,
    newParentId,
    newDepartmentId,
    newDept,
    newVisibility,
    newShareMemberIds,
    newCriteria,
    newStartDate,
    newTargetDate,
    newWeight,
    selectedOwnerMember,
  } = state;

  const openCreateObjectiveModal = useCallback(() => {
    // D11: 화면과 서버(core.can_create_mbo_goal_now)가 같은 판정
    if (goalsLocked && !canManagerCreateWhileLocked) {
      toastWarning(MBO_COPY.lockBlockCreate);
      return;
    }
    const ownerMemberId = newOwnerMemberId || viewerMemberId || '';
    if (ownerMemberId && !newOwnerMemberId) {
      setNewOwnerMemberId(ownerMemberId);
    }
    const ownerMember = orgMembers.find((m) => m.id === ownerMemberId);
    if (ownerMember) {
      setNewDepartmentId(ownerMember.departmentId ?? '');
      setNewDept(ownerMember.departmentName ?? '');
    } else if (goalActor.ledDepartmentIds.length === 1) {
      setNewDepartmentId(goalActor.ledDepartmentIds[0]);
      const ledName = orgDepartments.find((d) => d.id === goalActor.ledDepartmentIds[0])?.name;
      if (ledName) setNewDept(ledName);
    } else {
      setNewDepartmentId('');
      setNewDept('');
    }
    const defaultLevel = resolveMaxCreatableLevel(goalActor);
    setNewLevel(defaultLevel);
    setNewVisibility(
      defaultLevel === 'company' || defaultLevel === 'department' ? 'PUBLIC' : 'PRIVATE',
    );
    // 기본은 상위 미연결. 트리에서 선택한 목표가 적격 부모일 때만 프리필.
    const parents = listEligibleParentGoals(defaultLevel, existingGoalRefs);
    const selectedAsParent =
      selectedObjectiveId && parents.some((p) => p.id === selectedObjectiveId)
        ? selectedObjectiveId
        : '';
    setNewParentId(defaultLevel === 'company' ? '' : selectedAsParent);
    setShowCreateModal(true);
  }, [
    goalsLocked,
    canManagerCreateWhileLocked,
    viewerMemberId,
    newOwnerMemberId,
    goalActor,
    existingGoalRefs,
    selectedObjectiveId,
    orgDepartments,
    orgMembers,
    setNewOwnerMemberId,
    setNewDepartmentId,
    setNewDept,
    setNewLevel,
    setNewVisibility,
    setNewParentId,
    setShowCreateModal,
  ]);

  const handleCreateObjective = (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) {
      toastWarning(MBO_COPY.createGoalTitleRequired);
      return;
    }
    if (!orgId) {
      toastError(null, MBO_COPY.noOrgContext);
      return;
    }
    if (goalsLocked && !canManagerCreateWhileLocked) {
      toastWarning(MBO_COPY.lockBlockCreate);
      return;
    }
    if (!selectedOwnerMember?.userId) {
      toastWarning(MBO_COPY.pickOwnerMember);
      return;
    }
    if (newVisibility === 'PARTIAL' && newShareMemberIds.length === 0) {
      toastWarning(MBO_COPY.pickShareMembers);
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newStartDate) || !/^\d{4}-\d{2}-\d{2}$/.test(newTargetDate)) {
      toastWarning(MBO_COPY.createDateInvalid);
      return;
    }

    const parentId = newLevel === 'company' ? null : newParentId || null;
    const departmentId = selectedOwnerMember.departmentId || newDepartmentId || null;
    const departmentName =
      selectedOwnerMember.departmentName?.trim() ||
      (departmentId ? orgDepartments.find((d) => d.id === departmentId)?.name : null) ||
      newDept.trim() ||
      '부서';

    const gate = validateGoalCreation({
      actor: goalActor,
      request: { level: newLevel, parentId, departmentId, departmentName },
      existing: existingGoalRefs,
    });
    if (!gate.allowed) {
      toastWarning(gate.reason ?? MBO_COPY.createGoalBlocked);
      return;
    }

    const ownerName = selectedOwnerMember.displayName;
    const ownerUserId = selectedOwnerMember.userId;
    const visibility =
      newVisibility ||
      (newLevel === 'company' || newLevel === 'department' ? 'PUBLIC' : 'PRIVATE');

    setCreateBusy(true);
    mutateCreate(
      {
        resource: 'mbo_objectives',
        values: {
          organization_id: orgId,
          parent_id: parentId,
          level: newLevel,
          department_id: newLevel === 'department' ? departmentId : null,
          department_name: newLevel === 'company' ? null : departmentName,
          owner_id: ownerUserId,
          owner_name: ownerName,
          title: newTitle.trim(),
          success_criteria: newCriteria.trim(),
          start_date: newStartDate,
          target_date: newTargetDate,
          weight: newWeight,
          progress_rate: 0,
          status: 'draft',
          // G3: 목표치는 비중이 아니라 목표 문장(핵심 성공 기준)
          target_value: resolveCreateTargetValue(newCriteria),
          visibility_type: visibility,
        },
      },
      {
        onSuccess: async (result) => {
          const createdId = (result as { data?: { id?: string } })?.data?.id;
          let projectId: string | null = null;
          try {
            if (createdId) {
              if (visibility === 'PARTIAL') {
                await MboService.replaceGoalShares(orgId, createdId, newShareMemberIds);
              }
              const project = await MboService.ensureDefaultProject(orgId, {
                id: createdId,
                title: newTitle.trim(),
                owner_id: ownerUserId,
                owner_name: ownerName,
                start_date: newStartDate,
                target_date: newTargetDate,
              });
              projectId = project.id;
              const shares = await MboService.listObjectiveSharesByOrg(orgId).catch(
                () => new Map<string, string[]>(),
              );
              setSharesByObjective(shares);
            }
          } catch {
            toastWarning(MBO_COPY.createGoalProjectWarn);
          }
          void objQuery?.refetch?.();
          void projectQuery?.refetch?.();
          setShowCreateModal(false);
          setNewTitle('');
          setNewShareMemberIds([]);
          setNewVisibility('PRIVATE');
          setNewParentId('');
          setNewDepartmentId('');
          toastSuccess(MBO_COPY.createGoalSuccess);
          if (createdId) {
            focusObjectiveOnSchedule({
              objectiveId: createdId,
              projectId,
              openSheet: Boolean(projectId),
            });
          }
        },
        onError: mutationErrorHandler(MBO_COPY.createGoalFailed),
        onSettled: () => setCreateBusy(false),
      },
    );
  };

  return { openCreateObjectiveModal, handleCreateObjective, createBusy };
}