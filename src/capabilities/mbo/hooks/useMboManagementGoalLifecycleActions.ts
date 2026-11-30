import { useCallback } from 'react';
import { canTransitionMboStatus, type MboStatus } from '../domain/mboEngine';
import { MBO_COPY } from '../ui/mboUiCopy';
import { MboService } from '../services/mboService';
import type { MboVisibilityType } from '../domain/mboVisibilityEngine';
import type { MboManagementWorkspaceState } from './useMboManagementWorkspaceState';
import type { MboManagementObjectivesDerived } from './useMboManagementObjectivesDerived';
import {
  mutationErrorHandler,
  statusLabelKo,
  toastError,
  toastSuccess,
  toastWarning,
} from './mboWorkspaceActionHelpers';

export function useMboManagementGoalLifecycleActions(
  state: MboManagementWorkspaceState,
  obj: Pick<MboManagementObjectivesDerived, 'objectives'>,
) {
  const objectives = obj.objectives;

  const {
    orgId,
    projectQuery,
    changeRequestObjectiveId,
    setChangeRequestBusy,
    isManager,
    mutateUpdate,
    objQuery,
    setChangeRequestObjectiveId,
    setSharesByObjective,
    setNewShareMemberIds,
    sharesByObjective,
    setSharePickerObjectiveId,
    setSharePickerOpen,
    deleteGoalId,
    deleteReason,
    setDeleteGoalId,
    setDeleteReason,
  } = state;

  const submitGoalChangeRequest = useCallback(
    (reason: string) => {
      if (!changeRequestObjectiveId || !orgId) return;
      const trimmed = reason.trim();
      if (!trimmed) {
        toastWarning(MBO_COPY.changeRequestNeedReason);
        return;
      }
      const target = objectives.find((o) => o.id === changeRequestObjectiveId);
      if (!target) return;
      const transition = canTransitionMboStatus(target.status, 'submitted', { isManager });
      if (!transition.allowed) {
        toastWarning(transition.reason || '변경 요청을 보낼 수 없는 상태입니다.');
        return;
      }
      setChangeRequestBusy(true);
      mutateUpdate(
        {
          resource: 'mbo_objectives',
          id: changeRequestObjectiveId,
          values: { status: 'submitted', rejection_reason: trimmed },
        },
        {
          onSuccess: () => {
            void objQuery?.refetch?.();
            toastSuccess(MBO_COPY.changeRequestAppendedHint);
            setChangeRequestObjectiveId(null);
          },
          onError: mutationErrorHandler('요청 실패'),
          onSettled: () => setChangeRequestBusy(false),
        },
      );
    },
    [
      changeRequestObjectiveId,
      orgId,
      objectives,
      isManager,
      mutateUpdate,
      objQuery,
      setChangeRequestBusy,
      setChangeRequestObjectiveId,
    ],
  );

  const handleTransitionStatus = (id: string, targetStatus: MboStatus, reason?: string) => {
    const target = objectives.find((o) => o.id === id);
    if (!target) return;

    const transition = canTransitionMboStatus(target.status, targetStatus, {
      isManager,
      rejectionReason: reason,
    });
    if (!transition.allowed) {
      toastWarning(
        transition.reason ||
          MBO_COPY.transitionBlocked(statusLabelKo(target.status), statusLabelKo(targetStatus)),
      );
      return;
    }

    if (!orgId) {
      toastError(null, MBO_COPY.noOrgContextShort);
      return;
    }
    mutateUpdate(
      {
        resource: 'mbo_objectives',
        id,
        values: {
          status: targetStatus,
          rejection_reason: targetStatus === 'rejected' ? reason : null,
        },
      },
      {
        onSuccess: () => {
          void objQuery?.refetch?.();
          toastSuccess(MBO_COPY.statusChanged(statusLabelKo(targetStatus)));
        },
        onError: mutationErrorHandler(MBO_COPY.statusChangeFailed),
      },
    );
  };

  const handleChangeVisibility = useCallback(
    async (objectiveId: string, visibility: MboVisibilityType) => {
      if (!orgId) return;
      if (visibility === 'PARTIAL') {
        setSharePickerObjectiveId(objectiveId);
        setNewShareMemberIds(sharesByObjective.get(objectiveId) ?? []);
        setSharePickerOpen(true);
        return;
      }
      try {
        await MboService.updateGoalVisibility(orgId, objectiveId, visibility, []);
        const shares = await MboService.listObjectiveSharesByOrg(orgId);
        setSharesByObjective(shares);
        void objQuery?.refetch?.();
        toastSuccess(MBO_COPY.visibilityChanged);
      } catch (err) {
        toastError(err, MBO_COPY.visibilityChangeFailed);
      }
    },
    [
      orgId,
      sharesByObjective,
      objQuery,
      setSharePickerObjectiveId,
      setNewShareMemberIds,
      setSharePickerOpen,
      setSharesByObjective,
    ],
  );

  const handleConfirmSoftDelete = () => {
    if (!deleteGoalId || !deleteReason.trim()) {
      toastWarning(MBO_COPY.deleteReasonRequired);
      return;
    }
    void MboService.softDeleteObjective(deleteGoalId, deleteReason.trim())
      .then(() => {
        toastSuccess(MBO_COPY.deleteSuccess);
        setDeleteGoalId(null);
        setDeleteReason('');
        void objQuery?.refetch?.();
        void projectQuery?.refetch?.();
      })
      .catch((err) => toastError(err, MBO_COPY.deleteFailed));
  };

  return {
    submitGoalChangeRequest,
    handleTransitionStatus,
    handleChangeVisibility,
    handleConfirmSoftDelete,
  };
}