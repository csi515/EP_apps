import React, { useEffect } from 'react';
import { Pagination } from '@/shared/components/ui/Pagination';
import { useClientPagination } from '@/shared/hooks/useClientPagination';
import { canRequesterCancelApproval, canUserProcessStep } from '../domain/approvalEngine';
import { readRejectionHistory } from '../domain/approvalLine';
import {
  findPendingStepForRequest,
  isResearchGateApprovalEntity,
  type ApprovalRequestRow,
  type ApprovalStepRow,
} from '../services/approvalWorkflowService';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { ResponsiveTable, type ResponsiveColumn } from '@/shared/components/ui/ResponsiveTable';

type Props = {
  requests: ApprovalRequestRow[];
  steps: ApprovalStepRow[];
  userId: string;
  processingId: string | null;
  allowRequesterCancel?: boolean;
  onApprove: (req: ApprovalRequestRow) => void;
  onReject: (req: ApprovalRequestRow, stepId: string) => void;
  onResubmit: (req: ApprovalRequestRow) => void;
  onCancel?: (req: ApprovalRequestRow) => void;
  /** 필터·탭 변경 시 페이지 리셋 */
  filterKey?: string;
};

export const ApprovalRequestTable: React.FC<Props> = ({
  requests,
  steps,
  userId,
  processingId,
  allowRequesterCancel = true,
  onApprove,
  onReject,
  onResubmit,
  onCancel,
  filterKey = '',
}) => {
  const { page, pageSize, total, pagedItems, setPage, setPageSize } = useClientPagination(
    requests,
    20,
  );

  useEffect(() => {
    setPage(1);
  }, [filterKey, setPage]);

  if (requests.length === 0) {
    return (
      <EmptyState title="등록된 전자결재 문서가 없습니다." />
    );
  }

  const rows = pagedItems.map((req) => {
    const pending = findPendingStepForRequest(req, steps);
    const canAct =
      req.status === 'pending' &&
      pending &&
      canUserProcessStep(
        {
          id: pending.id,
          requestId: req.id,
          stepOrder: pending.step_order as 1,
          stepType: 'approval',
          approverId: pending.approver_id ?? '',
          approverName: pending.approver_name,
          status: 'pending',
        },
        userId
      );
    const canResubmit =
      req.status === 'draft' &&
      Boolean(req.rejection_reason) &&
      (!req.requester_id || req.requester_id === userId);
    const canCancel =
      Boolean(onCancel) &&
      canRequesterCancelApproval({
        status: req.status,
        requesterId: req.requester_id,
        viewerUserId: userId,
        allowRequesterCancel,
      });
    const history = readRejectionHistory(req.content ?? undefined);
    return { req, pending, canAct, canResubmit, canCancel, history };
  });
  type Row = (typeof rows)[number];
  const columns: ResponsiveColumn<Row>[] = [
    {
      key: 'title',
      header: '기안 문서',
      cellClassName: 'font-medium text-slate-900',
      render: ({ req, history }) => (
        <>
          <div>{req.title}</div>
          {isResearchGateApprovalEntity(req.entity_type) ? (
            <span className="mt-1 inline-block rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
              연구 게이트
            </span>
          ) : null}
          {history[0] ? (
            <p className="mt-1 text-[11px] text-rose-700">
              최근 반려: {history[history.length - 1].reason}
            </p>
          ) : null}
        </>
      ),
    },
    {
      key: 'requester',
      header: '기안자',
      render: ({ req }) => req.requester_name || '직원',
    },
    {
      key: 'step',
      header: '단계',
      render: ({ req }) => `${req.current_step_order} / ${req.total_steps}`,
    },
    {
      key: 'status',
      header: '상태',
      render: ({ req, pending }) => (
        <span
          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
            req.status === 'approved'
              ? 'bg-emerald-50 text-emerald-700'
              : req.status === 'canceled'
                ? 'bg-slate-100 text-slate-600'
                : req.status === 'draft' || req.status === 'rejected'
                  ? 'bg-rose-50 text-rose-700'
                  : 'bg-amber-50 text-amber-700'
          }`}
        >
          {req.status === 'approved' && '승인'}
          {req.status === 'rejected' && '반려'}
          {req.status === 'pending' && '심사 중'}
          {req.status === 'canceled' && '회수됨'}
          {req.status === 'draft' && (req.rejection_reason ? '반려 초안' : '임시 저장')}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '작업',
      align: 'right',
      render: ({ req, pending, canAct, canResubmit, canCancel }) => (
        <div className="flex justify-end gap-1.5">
          {canAct && pending ? (
            <>
              <button
                type="button"
                disabled={processingId === req.id}
                onClick={() => onApprove(req)}
                className="rounded bg-emerald-50 px-2 py-1 text-xs font-semibold text-emerald-700 disabled:opacity-50"
              >
                승인
              </button>
              <button
                type="button"
                disabled={processingId === req.id}
                onClick={() => onReject(req, pending.id)}
                className="rounded bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 disabled:opacity-50"
              >
                반려
              </button>
            </>
          ) : null}
          {canResubmit ? (
            <button
              type="button"
              onClick={() => onResubmit(req)}
              className="rounded bg-indigo-50 px-2 py-1 text-xs font-semibold text-indigo-700"
            >
              수정·재상신
            </button>
          ) : null}
          {canCancel ? (
            <button
              type="button"
              disabled={processingId === req.id}
              onClick={() => onCancel?.(req)}
              className="rounded bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700 disabled:opacity-50"
            >
              회수
            </button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3">
      <ResponsiveTable
        data={rows}
        columns={columns}
        keyExtractor={(r) => r.req.id}
        density="compact"
        framed={false}
      />
      <div className="px-3 pb-3">
        <Pagination
          current={page}
          pageSize={pageSize}
          total={total}
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>
    </div>
  );
};
