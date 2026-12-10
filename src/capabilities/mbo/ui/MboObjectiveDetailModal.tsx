import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Send } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { FormField } from '@/shared/components/ui/FormField';
import { Select } from '@/shared/components/ui/Select';
import { Input } from '@/shared/components/ui/Input';
import type { MboStatus } from '../domain/mboEngine';
import type { MboVisibilityType } from '../domain/mboVisibilityEngine';
import type { ObjectiveNode } from '../domain/mboObjectiveNode';
import {
  goalLockStatusLabel,
  resolveMboGoalLockView,
} from '../domain/mboTwoTierLockEngine';
import { levelLabelKo } from '../domain/mboGoalHierarchy';
import { MBO_COPY } from './mboUiCopy';

export type MboObjectiveDetailModalProps = {
  objective: ObjectiveNode;
  goalsLocked: boolean;
  canApproveReject?: boolean;
  hasLinkedProject: boolean;
  /** 정렬 목록에서 진입한 경우에만 전달 — `← 목록으로` 표시 */
  onBackToList?: () => void;
  onClose: () => void;
  onCreateProject?: () => void;
  onRequestApproval: (id: string) => void;
  onApprove: (id: string) => void;
  onOpenRejectModal: (id: string) => void;
  onOpenRevisionHistory?: (id: string) => void;
  onOpenRevise?: (id: string) => void;
  onOpenDelete?: (id: string) => void;
  onChangeVisibility?: (id: string, visibility: MboVisibilityType) => void;
  onOpenProjects?: () => void;
  onRequestGoalChange?: (id: string) => void;
  onSaveWeight?: (id: string, weight: number) => Promise<void> | void;
};

function statusBadge(status: MboStatus) {
  const map: Record<MboStatus, string> = {
    draft: 'bg-slate-100 text-slate-600',
    submitted: 'bg-amber-50 text-amber-700',
    approved: 'bg-blue-50 text-blue-700',
    rejected: 'bg-rose-50 text-rose-700',
    in_progress: 'bg-emerald-50 text-emerald-700',
    completed: 'bg-slate-100 text-slate-700',
    canceled: 'bg-slate-200 text-slate-500',
  };
  return (
    <span className={`rounded px-2 py-0.5 text-[10px] font-semibold ${map[status]}`}>
      {MBO_COPY.statusLabel[status] ?? status}
    </span>
  );
}

export const MboObjectiveDetailModal: React.FC<MboObjectiveDetailModalProps> = ({
  objective,
  goalsLocked,
  canApproveReject = false,
  hasLinkedProject,
  onBackToList,
  onClose,
  onCreateProject,
  onRequestApproval,
  onApprove,
  onOpenRejectModal,
  onOpenRevisionHistory,
  onOpenRevise,
  onOpenDelete,
  onChangeVisibility,
  onOpenProjects,
  onRequestGoalChange,
  onSaveWeight,
}) => {
  // D3·D8: 잠금 중에는 누구에게도 직접 수정(비중 저장·목표 수정)을 보여 주지 않는다 — 변경 승인 요청만
  const lockView = resolveMboGoalLockView(objective.status, goalsLocked);
  const canEditWeight = Boolean(onSaveWeight) && !lockView.isStrictLocked;
  const [weightDraft, setWeightDraft] = useState(objective.weight);
  const [weightBusy, setWeightBusy] = useState(false);

  useEffect(() => {
    setWeightDraft(objective.weight);
  }, [objective.id, objective.weight]);

  const weightDirty = weightDraft !== objective.weight;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={objective.title}
      maxWidth="lg"
      description={[
        levelLabelKo(objective.level),
        objective.departmentName,
        objective.ownerName,
        objective.level === 'department' && !objective.parentId
          ? MBO_COPY.parentGoalUnlinked
          : null,
      ]
        .filter(Boolean)
        .join(' · ')}
      footer={
        <div className="flex w-full flex-col gap-3">
          <div className="flex flex-col gap-2">
            {!hasLinkedProject && onCreateProject ? (
              <Button
                variant="primary"
                onClick={onCreateProject}
                data-testid="mbo-create-project-from-objective"
              >
                {MBO_COPY.ganttCreateProject}
              </Button>
            ) : null}
            {hasLinkedProject && onOpenProjects ? (
              <Button variant="secondary" onClick={onOpenProjects}>
                {MBO_COPY.openScheduleAndReport}
              </Button>
            ) : null}
            {objective.status === 'draft' ? (
              <Button
                variant="secondary"
                onClick={() => onRequestApproval(objective.id)}
                data-testid="mbo-detail-request-approval"
              >
                <Send className="h-3.5 w-3.5" />
                승인 요청
              </Button>
            ) : null}
            {objective.status === 'submitted' && canApproveReject ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="success"
                  onClick={() => onApprove(objective.id)}
                  data-testid="mbo-detail-approve"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  승인
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => onOpenRejectModal(objective.id)}
                  data-testid="mbo-detail-reject"
                >
                  반려
                </Button>
              </div>
            ) : null}
            {objective.status === 'submitted' && !canApproveReject ? (
              <p className="text-[11px] font-medium text-slate-600">
                {MBO_COPY.detailAwaitingApproval}
              </p>
            ) : null}
          </div>

          <div className="border-t border-slate-200 pt-3">
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
              {MBO_COPY.detailManageActions}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              {onChangeVisibility ? (
                <Select
                  wrapperClassName="sm:max-w-[11rem] sm:flex-none"
                  className="text-[11px] font-semibold"
                  value={objective.visibilityType || 'PRIVATE'}
                  aria-label="공개범위"
                  onChange={(e) =>
                    onChangeVisibility(objective.id, e.target.value as MboVisibilityType)
                  }
                >
                  <option value="PRIVATE">비공개</option>
                  <option value="PUBLIC">전체 공개</option>
                  <option value="PARTIAL">선택 공개</option>
                </Select>
              ) : null}
              <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                {lockView.isStrictLocked ? (
                  onRequestGoalChange ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onRequestGoalChange(objective.id)}
                      data-testid="mbo-detail-request-change"
                    >
                      목표 변경 승인 요청
                    </Button>
                  ) : null
                ) : onOpenRevise ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => onOpenRevise(objective.id)}
                    data-testid="mbo-detail-revise"
                  >
                    목표 수정
                  </Button>
                ) : null}
                {onOpenRevisionHistory ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenRevisionHistory(objective.id)}
                  >
                    이력
                  </Button>
                ) : null}
              </div>
              {onOpenDelete ? (
                <div className="flex w-full justify-end border-t border-slate-100 pt-2 sm:ml-auto sm:w-auto sm:border-t-0 sm:border-l sm:pl-3 sm:pt-0">
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => onOpenDelete(objective.id)}
                    data-testid="mbo-detail-delete"
                  >
                    삭제
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      }
    >
      <div className="space-y-4 text-xs" data-testid="mbo-objective-detail-modal">
        {onBackToList ? (
          <div className="-mt-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={onBackToList}
              data-testid="mbo-detail-back-to-list"
              className="-ml-2 text-slate-600"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
              {MBO_COPY.detailBackToList}
            </Button>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {statusBadge(objective.status)}
          {!canEditWeight ? (
            <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
              {MBO_COPY.weightShort(objective.weight)}
            </span>
          ) : null}
          <span className="font-semibold text-slate-800">진척 {objective.progressRate}%</span>
          <span className="rounded bg-amber-50 px-2 py-0.5 font-semibold text-amber-900">
            {goalLockStatusLabel(lockView.lockStatus)}
          </span>
        </div>

        {canEditWeight ? (
          <div className="flex flex-wrap items-end gap-2">
            <FormField
              label={MBO_COPY.weightLabel}
              htmlFor="mbo-detail-weight"
              className="min-w-[8rem] flex-1"
            >
              <Input
                id="mbo-detail-weight"
                type="number"
                min={1}
                max={100}
                value={weightDraft}
                onChange={(e) => setWeightDraft(Number(e.target.value))}
                inputSize="md"
                data-testid="mbo-detail-objective-weight"
              />
            </FormField>
            <Button
              variant="secondary"
              size="sm"
              disabled={!weightDirty || weightBusy || !Number.isFinite(weightDraft)}
              isLoading={weightBusy}
              data-testid="mbo-detail-weight-save"
              onClick={() => {
                const next = Math.min(100, Math.max(1, Math.round(weightDraft)));
                setWeightBusy(true);
                void Promise.resolve(onSaveWeight?.(objective.id, next))
                  .catch(() => undefined)
                  .finally(() => setWeightBusy(false));
              }}
            >
              비중 저장
            </Button>
          </div>
        ) : null}

        {lockView.isStrictLocked ? (
          <p className="text-[11px] font-semibold leading-relaxed text-slate-600">
            지금은 목표 문구·비중을 직접 고칠 수 없습니다. 일정과 메모·진척률은 담당자가 수정할 수
            있습니다.
          </p>
        ) : null}

        {objective.description ? (
          <p className="leading-relaxed text-slate-600">{objective.description}</p>
        ) : null}

        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
            <p className="text-[11px] font-semibold text-slate-700">{MBO_COPY.detailCriteriaLabel}</p>
            <p className="mt-1 leading-relaxed text-slate-600">{objective.successCriteria}</p>
          </div>

          <div className="rounded-lg border border-slate-200 px-3 py-2.5">
            <p className="text-[11px] font-semibold text-slate-700">{MBO_COPY.detailDueLabel}</p>
            <p className="mt-1 font-semibold tabular-nums text-slate-800">
              {objective.startDate} ~ {objective.targetDate}
            </p>
          </div>
        </div>

        {objective.status === 'rejected' && objective.rejectionReason ? (
          <div className="flex gap-2 rounded-lg border border-rose-100 bg-rose-50 p-2.5 text-rose-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>반려 사유: {objective.rejectionReason}</span>
          </div>
        ) : null}
      </div>
    </Modal>
  );
};
