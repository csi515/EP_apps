import React, { useCallback, useEffect, useState } from 'react';
import { useGetIdentity } from '@refinedev/core';
import { DocumentApprovalStepper } from './DocumentApprovalStepper';
import { ApprovalActionModal } from './ApprovalActionModal';
import {
  approveStep,
  listApprovalLines,
  listMyPendingApprovalLines,
  listOrgMembers,
  listRiskAssessments,
  rejectStep,
  type ApprovalLineRow,
  type RiskAssessmentRow,
} from '../services/riskAssessmentApprovalService';
import { readDocumentBody, type OrgMemberOption } from '../domain/sopStepDocument';
import type { ApprovalStepState } from '../domain/approvalEngine';
import { formatRevisionNo } from '../domain/sopNumberingAndAuditEngine';
import { Badge, Button, EmptyState, PageHeader } from '@/shared/components/ui';
import { Pagination } from '@/shared/components/ui/Pagination';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { useClientPagination } from '@/shared/hooks/useClientPagination';
import { InlineBusy } from '@/shared/components/ui/Skeleton';

type Identity = { id?: string };

function toStepState(row: ApprovalLineRow): ApprovalStepState {
  return {
    stepOrder: row.step_order as 1 | 2 | 3,
    stepType: row.step_type as ApprovalStepState['stepType'],
    assigneeId: row.assignee_id,
    assigneeName: row.assignee_name ?? undefined,
    actionStatus: row.action_status as ApprovalStepState['actionStatus'],
  };
}

/**
 * 내 결재 대기함 — 관리감독자/사업주가 검토·승인할 위험성평가 문서
 * 경로 개념: /workspace/approvals (산업 셸 탭 risk-approvals)
 */
export const RiskApprovalInboxView: React.FC = () => {
  const { data: identity } = useGetIdentity<Identity>();
  const userId = identity?.id ?? '';
  const [pending, setPending] = useState<ApprovalLineRow[]>([]);
  const [docs, setDocs] = useState<Record<string, RiskAssessmentRow>>({});
  const [membersByOrg, setMembersByOrg] = useState<Record<string, OrgMemberOption[]>>({});
  const [stepsByDoc, setStepsByDoc] = useState<Record<string, ApprovalStepState[]>>({});
  const [selected, setSelected] = useState<ApprovalLineRow | null>(null);
  const [modalMode, setModalMode] = useState<'approve' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const pendingPager = useClientPagination(pending, 20);

  const reload = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const lines = await listMyPendingApprovalLines(userId);
      setPending(lines);
      const orgIds = [...new Set(lines.map((l) => l.organization_id))];
      const map: Record<string, RiskAssessmentRow> = {};
      const memberMap: Record<string, OrgMemberOption[]> = {};
      for (const orgId of orgIds) {
        const [list, members] = await Promise.all([listRiskAssessments(orgId), listOrgMembers(orgId)]);
        for (const row of list) map[row.id] = row;
        memberMap[orgId] = members;
      }
      setDocs(map);
      setMembersByOrg(memberMap);

      const stepMap: Record<string, ApprovalStepState[]> = {};
      for (const line of lines) {
        const all = await listApprovalLines(line.assessment_id);
        stepMap[line.assessment_id] = all.map(toStepState);
      }
      setStepsByDoc(stepMap);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '대기함 조회 실패');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return (
    <WorkPageFrame width="hub">
      <PageHeader
        title="내 결재 대기함"
        description="사업주·관리감독자가 검토/승인해야 할 작업표준·위험성평가 문서를 모았습니다."
      />

      {loading ? <InlineBusy label="불러오는 중…" /> : null}
      {error ? <p className="text-sm text-rose-600">{error}</p> : null}

      {pending.length === 0 && !loading ? (
        <EmptyState title="대기 중인 결재 문서가 없습니다." />
      ) : (
        <div className="space-y-3">
          <ul className="space-y-3">
            {pendingPager.pagedItems.map((line) => {
              const doc = docs[line.assessment_id];
              return (
                <li key={line.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <Badge variant="warning" size="sm">
                        {line.step_order === 2 ? '검토 대기' : '최종 승인 대기'}
                      </Badge>
                      <h3 className="mt-1 text-base font-bold text-slate-900">
                        {doc?.title ?? line.assessment_id}
                      </h3>
                      <p className="text-sm text-slate-500">
                        {doc?.process_name ?? '-'} ·{' '}
                        {formatRevisionNo(Math.max(0, (doc?.current_version ?? 1) - 1))} ·{' '}
                        {doc?.document_no}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="success"
                        onClick={() => {
                          setSelected(line);
                          setModalMode('approve');
                        }}
                      >
                        {line.step_order === 2 ? '검토 승인 / 상신' : '최종 승인'}
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        onClick={() => {
                          setSelected(line);
                          setModalMode('reject');
                        }}
                      >
                        반려
                      </Button>
                    </div>
                  </div>
                  <div className="mt-3">
                    <DocumentApprovalStepper
                      steps={stepsByDoc[line.assessment_id] ?? [toStepState(line)]}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination
            current={pendingPager.page}
            pageSize={pendingPager.pageSize}
            total={pendingPager.total}
            onPageChange={pendingPager.setPage}
            onPageSizeChange={pendingPager.setPageSize}
          />
        </div>
      )}

      <ApprovalActionModal
        open={Boolean(selected && modalMode)}
        mode={modalMode}
        title={docs[selected?.assessment_id ?? '']?.title ?? '결재 처리'}
        stepOrder={(selected?.step_order === 3 ? 3 : 2) as 2 | 3}
        requireNextAssignee={selected?.step_order === 2}
        defaultNextAssigneeId={
          selected
            ? readDocumentBody(docs[selected.assessment_id]?.snapshot_payload).intendedApproverId ?? ''
            : ''
        }
        nextAssigneeOptions={(selected ? membersByOrg[selected.organization_id] ?? [] : []).map((member) => ({
          value: member.userId,
          label: `${member.name} · ${member.role}`,
        }))}
        onClose={() => {
          setSelected(null);
          setModalMode(null);
        }}
        onApprove={async ({ signature, comment, nextAssigneeId }) => {
          if (!selected) return;
          await approveStep({
            assessmentId: selected.assessment_id,
            stepOrder: selected.step_order,
            signature,
            comment,
            nextAssigneeId,
          });
          await reload();
        }}
        onReject={async (reason) => {
          if (!selected) return;
          await rejectStep({
            assessmentId: selected.assessment_id,
            stepOrder: selected.step_order,
            rejectReason: reason,
          });
          await reload();
        }}
      />
    </WorkPageFrame>
  );
};
