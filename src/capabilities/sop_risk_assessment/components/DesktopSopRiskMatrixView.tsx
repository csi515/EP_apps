import React, { useEffect, useMemo, useState } from 'react';
import { confirmAction } from '@/shared/feedback/uiFeedback';
import { Link } from 'react-router-dom';
import { Eye, History, Plus, Printer, Send, Trash2 } from 'lucide-react';
import { DocumentApprovalStepper } from './DocumentApprovalStepper';
import { SopNewDocumentModal, SopReviseModal } from './SopDocumentModals';
import { RevisionHistoryModal } from './RevisionHistoryModal';
import { SopProhibitedList } from './SopProhibitedList';
import { SopStepMatrixTable } from './SopStepMatrixTable';
import { useSopRiskWorkspace } from './useSopRiskWorkspace';
import { formatRevisionNo } from '../domain/sopNumberingAndAuditEngine';
import type { ApprovalStepState } from '../domain/approvalEngine';
import type { ApprovalLineRow } from '../services/riskAssessmentApprovalService';
import type { RejectionNote } from '../domain/sopStepDocument';
import { Button } from '@/shared/components/ui';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Pagination } from '@/shared/components/ui/Pagination';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { ContentFadeIn } from '@/shared/components/ui/ContentFadeIn';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { useClientPagination } from '@/shared/hooks/useClientPagination';
import { SOP_RISK_UI_COPY } from '../ui/sopRiskUiCopy';
import { SOP_RISK_SETUP_DEFAULTS } from '../setupSchema';

function RejectionRecord({
  history,
  lines,
}: {
  history: RejectionNote[];
  lines: ApprovalLineRow[];
}) {
  const extras: RejectionNote[] = lines
    .filter((line) => line.action_status === 'REJECTED' && line.comment)
    .filter(
      (line) =>
        !history.some((note) => note.reason === line.comment && note.stepOrder === line.step_order)
    )
    .map((line) => ({
      id: line.id,
      stepOrder: line.step_order,
      stepLabel: line.step_order === 3 ? '최종 승인' : '검토',
      reason: line.comment ?? '',
      rejectedAt: line.action_at,
    }));
  const notes = [...history, ...extras];
  if (notes.length === 0) return null;
  return (
    <div className="mt-3 space-y-2">
      <p className="text-sm font-bold text-rose-900">반려 기록. 내용을 반영해 수정한 뒤 다시 검토를 요청할 수 있습니다.</p>
      <ol className="space-y-2">
      {notes.map((note) => (
        <li key={note.id} className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-950">
          <p className="font-bold">
            {note.stepLabel} 반려
            {note.rejectedAt ? ` · ${new Date(note.rejectedAt).toLocaleString('ko-KR')}` : ''}
          </p>
          <p className="mt-1 whitespace-pre-wrap">{note.reason}</p>
        </li>
      ))}
      </ol>
    </div>
  );
}

function toStep(row: ApprovalLineRow): ApprovalStepState {
  return {
    stepOrder: row.step_order as 1 | 2 | 3,
    stepType: row.step_type as ApprovalStepState['stepType'],
    assigneeId: row.assignee_id,
    assigneeName: row.assignee_name ?? undefined,
    actionStatus: row.action_status as ApprovalStepState['actionStatus'],
    comment: row.comment,
  };
}

const STATUS_LABEL: Record<string, string> = {
  DRAFT: '초안',
  REVIEW_PENDING: '검토 중',
  APPROVAL_PENDING: '승인 대기',
  APPROVED: '승인',
  LOCKED: '잠금',
};

export const DesktopSopRiskMatrixView: React.FC = () => {
  const workspace = useSopRiskWorkspace();
  const [showNew, setShowNew] = useState(false);
  const [showRevise, setShowRevise] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [docQuery, setDocQuery] = useState('');

  const canCreate = Boolean(workspace.userId);
  const doc = workspace.selected;
  const live = workspace.viewVersion === 'live';
  const memberNameById = useMemo(
    () => Object.fromEntries(workspace.members.map((m) => [m.userId, m.name])),
    [workspace.members]
  );

  const filteredDocList = useMemo(() => {
    const q = docQuery.trim().toLowerCase();
    if (!q) return workspace.filteredDocs;
    return workspace.filteredDocs.filter(
      (item) =>
        item.document_no.toLowerCase().includes(q) ||
        item.process_name.toLowerCase().includes(q) ||
        (item.title ?? '').toLowerCase().includes(q),
    );
  }, [workspace.filteredDocs, docQuery]);

  const docPager = useClientPagination(filteredDocList, 20);
  useEffect(() => {
    docPager.setPage(1);
  }, [workspace.departmentFilter, docQuery, docPager.setPage]);

  return (
    <WorkPageFrame width="hub" data-testid="desktop-sop-risk-matrix">
      <p className="mb-2 text-xs text-slate-500 print:hidden">
        {SOP_RISK_UI_COPY.independentApprovalNote}{' '}
        {SOP_RISK_UI_COPY.auditCycleHint(SOP_RISK_SETUP_DEFAULTS.regularAuditCycleMonths)}
      </p>
      <p className="mb-3 print:hidden">
        <Link
          to="/workspace/sop-risk/inbox"
          className="inline-flex min-h-[44px] items-center text-sm font-bold text-indigo-700 underline-offset-2 hover:underline"
        >
          {SOP_RISK_UI_COPY.inboxLink}
        </Link>
      </p>
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 text-xs font-bold text-slate-700">
            부서
            <Select
              variant="ghost"
              selectSize="sm"
              fullWidth={false}
              wrapperClassName="max-w-[12rem]"
              aria-label="부서 필터"
              value={workspace.departmentFilter}
              onChange={(event) =>
                workspace.setDepartmentFilter(event.target.value as typeof workspace.departmentFilter)
              }
            >
              <option value="all">전체 ({workspace.departmentCounts.all})</option>
              {workspace.departments.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.name} ({workspace.departmentCounts.byId[dept.id] ?? 0})
                </option>
              ))}
              {workspace.departmentCounts.unassigned > 0 ? (
                <option value="unassigned">
                  부서 미지정 ({workspace.departmentCounts.unassigned})
                </option>
              ) : null}
            </Select>
          </label>
          <Select
            fullWidth={false} wrapperClassName="min-w-[14rem]" className="font-bold"
            aria-label="작업표준 문서"
            value={doc?.document_no ?? ''}
            onChange={(event) => {
              const next = workspace.filteredDocs.find(
                (item) => item.document_no === event.target.value
              );
              if (next) void workspace.selectDoc(next.id);
            }}
          >
            {workspace.filteredDocs.length === 0 ? (
              <option value="">이 부서에 문서 없음</option>
            ) : null}
            {workspace.filteredDocs.map((item) => (
              <option key={item.id} value={item.document_no}>
                {item.document_no} - {item.process_name}
              </option>
            ))}
          </Select>
          {canCreate ? (
            <Button
              type="button"
              variant="primary"
              size="md"
              data-testid="sop-risk-create-open"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() => setShowNew(true)}
            >
              신규 공정 표준 등록
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex h-11 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-bold">
            <History className="h-4 w-4" />
            이력
            <Select
              variant="ghost"
              selectSize="sm"
              fullWidth={false}
              aria-label="이력 버전"
              value={workspace.viewVersion === 'live' ? 'live' : String(workspace.viewVersion)}
              onChange={(event) =>
                workspace.setViewVersion(event.target.value === 'live' ? 'live' : Number(event.target.value))
              }
            >
              <option value="live">
                현재 {doc ? `${formatRevisionNo((doc.current_version ?? 1) - 1)} · ${STATUS_LABEL[doc.status] ?? doc.status}` : ''}
              </option>
              {workspace.revisions.map((revision) => (
                <option key={revision.id} value={revision.version}>
                  v{revision.version} {formatRevisionNo(revision.version - 1)} 승인본
                </option>
              ))}
            </Select>
          </label>
          <Button type="button" variant="outline" leftIcon={<Eye className="h-3.5 w-3.5" />} onClick={() => setShowHistory(true)}>
            제·개정 이력 카드
          </Button>
          <Button type="button" variant="outline" leftIcon={<Printer className="h-3.5 w-3.5" />} onClick={() => window.print()}>
            현장 인쇄/PDF
          </Button>
          {doc && (doc.status === 'APPROVED' || doc.status === 'LOCKED') && live ? (
            <Button type="button" leftIcon={<Send className="h-3.5 w-3.5" />} onClick={() => setShowRevise(true)}>
              개정 기안
            </Button>
          ) : null}
        </div>
      </header>

      <section className="space-y-2 rounded-2xl border border-slate-200 bg-white p-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-slate-800">문서 목록</h2>
          <Input
            type="search"
            value={docQuery}
            onChange={(e) => setDocQuery(e.target.value)}
            placeholder="문서번호·공정명 검색"
            wrapperClassName="min-w-[12rem] flex-1"
            aria-label="문서 검색"
          />
        </div>
        {filteredDocList.length === 0 ? (
          <p className="py-4 text-center text-xs text-slate-500">표시할 문서가 없습니다.</p>
        ) : (
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
            {docPager.pagedItems.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => void workspace.selectDoc(item.id)}
                  className={`flex min-h-[44px] w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm ${
                    doc?.id === item.id
                      ? 'bg-indigo-50 font-semibold text-indigo-900'
                      : 'bg-white text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  <span className="min-w-0 truncate">
                    {item.document_no} · {item.process_name}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">
                    {STATUS_LABEL[item.status] ?? item.status}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <Pagination
          current={docPager.page}
          pageSize={docPager.pageSize}
          total={docPager.total}
          onPageChange={docPager.setPage}
          onPageSizeChange={docPager.setPageSize}
        />
      </section>

      {workspace.error ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{workspace.error}</p> : null}
      {workspace.message ? <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{workspace.message}</p> : null}
      {workspace.revisionDraftOpen && !live ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm font-bold text-amber-900 print:hidden">
          {SOP_RISK_UI_COPY.revisionDraftViewingApproved(Number(workspace.viewVersion))}
          <Button
            type="button"
            className="ml-3"
            variant="secondary"
            onClick={() => workspace.setViewVersion('live')}
          >
            {SOP_RISK_UI_COPY.editRevisionDraft}
          </Button>
        </div>
      ) : null}
      {workspace.revisionDraftOpen && live ? (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 p-3 text-sm font-bold text-sky-950 print:hidden">
          {SOP_RISK_UI_COPY.revisionDraftEditing}
          {workspace.latestApprovedVersion != null ? (
            <Button
              type="button"
              className="ml-3"
              variant="secondary"
              onClick={() => workspace.setViewVersion(workspace.latestApprovedVersion!)}
            >
              {SOP_RISK_UI_COPY.viewApprovedVersion}
            </Button>
          ) : null}
        </div>
      ) : null}
      {!workspace.revisionDraftOpen && !live ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm font-bold text-amber-900 print:hidden">
          {SOP_RISK_UI_COPY.viewingApprovedVersion(Number(workspace.viewVersion))}
          <Button
            type="button"
            className="ml-3"
            variant="secondary"
            onClick={() => workspace.setViewVersion('live')}
          >
            현재 문서로
          </Button>
        </div>
      ) : null}

      <ContentFadeIn
        motionKey={`${workspace.departmentFilter}-${doc?.id ?? 'none'}-${live ? 'live' : workspace.viewVersion}`}
        className="space-y-6"
      >
      {!doc && !workspace.loading ? (
        <EmptyState
          title={
            workspace.docs.length === 0
              ? '등록된 작업표준이 없습니다.'
              : '선택한 부서에 해당하는 작업표준이 없습니다.'
          }
          description={
            workspace.docs.length === 0
              ? '신규 공정 표준을 만들면 초안 단계에서 작업 단계와 위험성평가를 함께 작성합니다.'
              : '부서 필터를 「전체」로 바꾸거나 신규 문서를 등록하세요.'
          }
        />
      ) : null}

      {doc ? (
        <>
          <section className="rounded-3xl border border-slate-200 bg-white p-6">
            <p className="text-xs font-bold text-indigo-700">
              {workspace.body.deptCode} {workspace.body.deptName} · {doc.document_no}_{formatRevisionNo(doc.current_version - 1)}
            </p>
            {workspace.editable ? (
              <label className="mt-2 block text-xs font-bold text-slate-600">
                공정 / 작업 명칭
                <Input
                  maxLength={64}
                  inputSize="md" className="mt-1 font-black"
                  value={workspace.processName}
                  onChange={(event) => workspace.setProcessName(event.target.value)}
                />
              </label>
            ) : (
              <h1 className="mt-2 text-2xl font-black text-slate-900 sm:text-3xl">{doc.process_name}</h1>
            )}
            <p className="mt-1 text-sm text-slate-500">
              상태 {STATUS_LABEL[doc.status] ?? doc.status} · 작업 단계 {workspace.body.steps.length}개
              {!live ? ` · ${SOP_RISK_UI_COPY.viewingApprovedVersion(Number(workspace.viewVersion))}` : ''}
            </p>
            <div className="mt-4">
              <DocumentApprovalStepper steps={workspace.lines.map(toStep)} />
              <RejectionRecord
                history={workspace.body.rejectionHistory}
                lines={workspace.lines}
              />
            </div>
            {workspace.editable ? (
              <div className="mt-4 grid gap-2 lg:grid-cols-[1fr_1fr_auto_auto_auto]">
                <Select
                  selectSize="lg" fullWidth={false}
                  aria-label="검토자"
                  value={workspace.body.intendedReviewerId ?? ''}
                  onChange={(event) => workspace.setReviewer(event.target.value)}
                >
                  <option value="">검토자 선택</option>
                  {workspace.members.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {member.name} · {member.role}
                    </option>
                  ))}
                </Select>
                <Select
                  selectSize="lg" fullWidth={false}
                  aria-label="최종 승인자"
                  value={workspace.body.intendedApproverId ?? ''}
                  onChange={(event) => workspace.setApprover(event.target.value)}
                >
                  <option value="">최종 승인자 선택</option>
                  {workspace.members.map((member) => (
                    <option key={`approver-${member.userId}`} value={member.userId}>
                      {member.name} · {member.role}
                    </option>
                  ))}
                </Select>
                <Button type="button" variant="outline" onClick={() => void workspace.save()} isLoading={workspace.busy}>
                  초안 저장
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void workspace.submit()}
                  isLoading={workspace.busy}
                >
                  {workspace.body.rejectionHistory.length > 0
                    ? SOP_RISK_UI_COPY.resubmitReview
                    : SOP_RISK_UI_COPY.submitReview}
                </Button>
                {workspace.canDelete ? (
                  <Button
                    type="button"
                    variant="ghost"
                    leftIcon={<Trash2 className="h-4 w-4" />}
                    disabled={workspace.busy}
                    onClick={() => {
                      void confirmAction({
                        title: SOP_RISK_UI_COPY.deleteDraft,
                        message: SOP_RISK_UI_COPY.deleteDraftConfirm,
                        confirmText: '삭제',
                        isDestructive: true,
                      }).then((ok) => {
                        if (ok) void workspace.deleteDraft();
                      });
                    }}
                  >
                    {SOP_RISK_UI_COPY.deleteDraft}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </section>

          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 print:hidden">
              <h2 className="text-sm font-black text-slate-800">작업 단계 · 위험성평가</h2>
              {workspace.editable ? (
                <Button type="button" variant="secondary" onClick={workspace.addStep}>
                  단계 추가
                </Button>
              ) : null}
            </div>
            <SopStepMatrixTable
              docNo={doc.document_no}
              steps={workspace.body.steps}
              editable={workspace.editable}
              onChange={workspace.setSteps}
            />
          </section>

          <SopProhibitedList
            actions={workspace.body.prohibitedActions}
            editable={workspace.editable}
            onChange={workspace.setProhibited}
          />
        </>
      ) : null}
      </ContentFadeIn>

      <SopNewDocumentModal
        open={showNew}
        existingDocNos={workspace.docs.map((item) => item.document_no)}
        departments={workspace.departments}
        preferredDepartmentId={
          workspace.departmentFilter !== 'all' && workspace.departmentFilter !== 'unassigned'
            ? workspace.departmentFilter
            : null
        }
        onClose={() => setShowNew(false)}
        onCreate={(input) => workspace.createDoc(input)}
      />
      {doc ? (
        <SopReviseModal
          open={showRevise}
          docNo={doc.document_no}
          processName={doc.process_name}
          nextVersion={doc.current_version + 1}
          onClose={() => setShowRevise(false)}
          onRevise={(reason, occasional) => workspace.revise(reason, occasional)}
        />
      ) : null}
      <RevisionHistoryModal
        open={showHistory}
        currentVersion={doc?.current_version ?? 1}
        revisions={workspace.revisions}
        pendingSnapshot={
          doc && doc.status === 'DRAFT' ? (doc.snapshot_payload as Record<string, unknown>) : null
        }
        memberNameById={memberNameById}
        onClose={() => setShowHistory(false)}
        onOpenVersion={(version) => workspace.setViewVersion(version)}
      />
    </WorkPageFrame>
  );
};
