import React, { useMemo } from 'react';
import type { RevisionRow } from '../services/riskAssessmentApprovalService';
import {
  countHazardsInSnapshot,
  readDocumentBody,
  readPendingRevisionAudit,
  type PendingRevisionAudit,
} from '../domain/sopStepDocument';
import { Button } from '@/shared/components/ui';
import { Modal } from '@/shared/components/ui/Modal';
import { SelectableCard } from '@/shared/components/ui/SelectableCard';
import { formatRevisionNo } from '../domain/sopNumberingAndAuditEngine';

type Props = {
  open: boolean;
  currentVersion: number;
  revisions: RevisionRow[];
  /** 승인 전 개정 초안 스냅샷(live) — 기안 메타를 이력에서 바로 본다 */
  pendingSnapshot?: Record<string, unknown> | null;
  memberNameById?: Record<string, string>;
  onClose: () => void;
  onOpenVersion?: (version: number) => void;
};

function revisedMeta(snapshot: Record<string, unknown>): {
  revisedByName: string | null;
  revisedAt: string | null;
} {
  const raw = snapshot as Record<string, unknown>;
  const nested = (raw.payload && typeof raw.payload === 'object'
    ? (raw.payload as Record<string, unknown>)
    : raw) as Record<string, unknown>;
  const revisedByName =
    (typeof raw.revised_by_name === 'string' && raw.revised_by_name) ||
    (typeof nested._pendingRevisedByName === 'string' && nested._pendingRevisedByName) ||
    null;
  const revisedAt =
    (typeof raw.revised_at === 'string' && raw.revised_at) ||
    (typeof nested._pendingRevisedAt === 'string' && nested._pendingRevisedAt) ||
    null;
  void readDocumentBody(snapshot);
  return { revisedByName, revisedAt };
}

function revisionTypeLabel(type: string): string {
  if (type === 'OCCASIONAL') return '수시 개정';
  if (type === 'PERIODIC') return '정기 개정';
  if (type === 'INITIAL') return '최초 승인';
  return type;
}

type FrozenApprovalLine = {
  stepOrder: number;
  stepType: string;
  assigneeName: string;
  actionStatus: string;
  actionAt: string | null;
};

function stepTypeLabel(stepType: string): string {
  if (stepType === 'DRAFT') return '작성';
  if (stepType === 'REVIEW') return '검토';
  if (stepType === 'APPROVE') return '승인';
  return stepType;
}

function readApprovalLines(snapshot: Record<string, unknown>): FrozenApprovalLine[] {
  const raw = snapshot.approval_lines;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const row = item as Record<string, unknown>;
      const stepOrder = typeof row.step_order === 'number' ? row.step_order : Number(row.step_order);
      if (!Number.isFinite(stepOrder)) return null;
      return {
        stepOrder,
        stepType: typeof row.step_type === 'string' ? row.step_type : '',
        assigneeName:
          (typeof row.assignee_name === 'string' && row.assignee_name) ||
          (typeof row.assignee_id === 'string' ? row.assignee_id.slice(0, 8) : '—'),
        actionStatus: typeof row.action_status === 'string' ? row.action_status : '',
        actionAt: typeof row.action_at === 'string' ? row.action_at : null,
      };
    })
    .filter((row): row is FrozenApprovalLine => row !== null)
    .sort((a, b) => a.stepOrder - b.stepOrder);
}

function PendingDraftCard({ pending }: { pending: PendingRevisionAudit }) {
  return (
    <li className="rounded-xl border border-amber-200 bg-amber-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-black text-amber-950">
          개정 초안 · {revisionTypeLabel(pending.revisionType)}
        </p>
        <p className="text-xs text-amber-800">
          {pending.revisedAt ? new Date(pending.revisedAt).toLocaleString('ko-KR') : '대기 중'}
        </p>
      </div>
      <p className="mt-2 text-sm text-amber-950 whitespace-pre-wrap">
        {pending.revisionReason || '사유 없음'}
      </p>
      <dl className="mt-3 grid gap-1 text-xs text-amber-900 sm:grid-cols-2">
        <div>
          <dt className="font-semibold">개정 기안</dt>
          <dd>{pending.revisedByName || '—'}</dd>
        </div>
        <div>
          <dt className="font-semibold">최종 승인</dt>
          <dd>미승인 (초안)</dd>
        </div>
      </dl>
    </li>
  );
}

export const RevisionHistoryModal: React.FC<Props> = ({
  open,
  currentVersion,
  revisions,
  pendingSnapshot = null,
  memberNameById = {},
  onClose,
  onOpenVersion,
}) => {
  const sorted = useMemo(
    () => [...revisions].sort((a, b) => b.version - a.version),
    [revisions]
  );
  const pending = useMemo(
    () => (pendingSnapshot ? readPendingRevisionAudit(pendingSnapshot) : null),
    [pendingSnapshot]
  );

  const subtitle = `현재 ${formatRevisionNo(Math.max(0, currentVersion - 1))} · 승인본 ${revisions.length}건${pending ? ' · 개정 초안 진행 중' : ''}`;

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title="제·개정 이력"
      description={subtitle}
      maxWidth="4xl"
      footer={
        <div className="flex w-full justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            닫기
          </Button>
        </div>
      }
    >
        {sorted.length === 0 && !pending ? (
          <p className="text-sm text-slate-500">승인된 개정 스냅샷이 없습니다.</p>
        ) : (
          <ul className="space-y-3">
            {pending ? <PendingDraftCard pending={pending} /> : null}
            {sorted.map((rev) => {
              const meta = revisedMeta(rev.snapshot_payload);
              const approvalLines = readApprovalLines(rev.snapshot_payload);
              const approverName =
                memberNameById[rev.approved_by] || rev.approved_by.slice(0, 8);
              return (
                <li key={rev.id}>
                  <SelectableCard
                    type="button"
                    padding="lg"
                    onClick={() => {
                      onOpenVersion?.(rev.version);
                      onClose();
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-black text-slate-900">
                        v{rev.version} · {formatRevisionNo(rev.version - 1)} · {rev.revision_type}
                      </p>
                      <p className="text-xs text-slate-500">
                        {new Date(rev.approved_at).toLocaleString('ko-KR')}
                      </p>
                    </div>
                    <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap">{rev.revision_reason}</p>
                    <dl className="mt-3 grid gap-1 text-xs text-slate-600 sm:grid-cols-2">
                      <div>
                        <dt className="font-semibold">개정 기안</dt>
                        <dd>
                          {meta.revisedByName || '—'}
                          {meta.revisedAt
                            ? ` · ${new Date(meta.revisedAt).toLocaleString('ko-KR')}`
                            : ''}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold">최종 승인</dt>
                        <dd>{approverName}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold">공정명</dt>
                        <dd>{(rev.snapshot_payload.process_name as string) || '-'}</dd>
                      </div>
                      <div>
                        <dt className="font-semibold">위험요인</dt>
                        <dd>{countHazardsInSnapshot(rev.snapshot_payload)}건</dd>
                      </div>
                    </dl>
                    {approvalLines.length > 0 ? (
                      <ul className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600">
                        {approvalLines.map((line) => (
                          <li key={`${rev.id}-${line.stepOrder}`}>
                            <span className="font-semibold">{stepTypeLabel(line.stepType)}</span>
                            {' · '}
                            {line.assigneeName}
                            {line.actionAt
                              ? ` · ${new Date(line.actionAt).toLocaleString('ko-KR')}`
                              : ''}
                            {line.actionStatus ? ` · ${line.actionStatus}` : ''}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </SelectableCard>
                </li>
              );
            })}
          </ul>
        )}
    </Modal>
  );
};
