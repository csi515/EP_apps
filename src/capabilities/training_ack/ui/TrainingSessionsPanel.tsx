import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { confirmAction, showErrorToast, showToast } from '@/shared/feedback/uiFeedback';
import { Button } from '@/shared/components/ui/Button';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { FORM_CONTROL_CLASS, FormField } from '@/shared/components/ui/FormField';
import { Pagination } from '@/shared/components/ui/Pagination';
import { Input } from '@/shared/components/ui/Input';
import { Select } from '@/shared/components/ui/Select';
import { InlineBusy } from '@/shared/components/ui/Skeleton';
import { useClientPagination } from '@/shared/hooks/useClientPagination';
import {
  filterNewMemberIds,
  OrgTreeMemberPickerModal,
} from '@/shared/components/org/OrgTreeMemberPickerModal';
import {
  attendanceConfirmLabel,
  attendanceConfirmProgress,
  canAddSessionNominees,
  canDecideTrainingSession,
  formatAckedAt,
  isAttendanceConfirmed,
  trainingSessionStatusLabel,
} from '../domain/trainingAckEngine';
import type {
  TrainingAttendanceRow,
  TrainingCourseRow,
  TrainingSessionAttachmentRow,
} from '../trainingAckTypes';
import {
  addSessionNominees,
  createTrainingSession,
  decideTrainingSession,
  deleteTrainingSession,
  listAttendanceForSession,
  listSessionAttachments,
  listTrainingSessions,
  replaceSessionNominees,
  setAttendanceOutcome,
  submitTrainingSession,
  updateTrainingSession,
  type TrainingSessionRow,
} from '../trainingSessionService';
import type { TrainingOption } from './trainingManageLoaders';
import { TrainingSessionAttachmentsPanel } from './TrainingSessionAttachmentsPanel';
import {
  TrainingSessionFormModal,
  type TrainingSessionFormValues,
} from './TrainingSessionFormModal';
import { TrainingSessionPrintView } from './TrainingSessionPrintView';
import { TRAINING_COPY } from './trainingUiCopy';

type Props = {
  organizationId: string;
  memberId: string | null;
  canManage: boolean;
  members: TrainingOption[];
  courses: TrainingCourseRow[];
};

export const TrainingSessionsPanel: React.FC<Props> = ({
  organizationId,
  memberId,
  canManage,
  members,
  courses,
}) => {
  const [sessions, setSessions] = useState<TrainingSessionRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [attendance, setAttendance] = useState<TrainingAttendanceRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<'create' | 'edit'>('create');
  const [decisionComment, setDecisionComment] = useState('');
  const [addMissingOpen, setAddMissingOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const [printAttachments, setPrintAttachments] = useState<TrainingSessionAttachmentRow[]>([]);

  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [filterQuery, setFilterQuery] = useState('');
  const [filterInstructor, setFilterInstructor] = useState('');

  const selected = useMemo(
    () => sessions.find((s) => s.id === selectedId) ?? null,
    [sessions, selectedId],
  );

  const canEditSelected = Boolean(
    selected &&
      selected.status === 'DRAFT' &&
      (canManage || (memberId && selected.created_by === memberId)),
  );

  const canAddMissing = Boolean(
    selected &&
      canAddSessionNominees({ canManage, status: selected.status }),
  );

  const canAttach = Boolean(
    selected &&
      (canManage || (memberId && selected.created_by === memberId)),
  );

  const lockedNomineeIds = useMemo(
    () => attendance.map((a) => a.member_id),
    [attendance],
  );

  const pendingMine = useMemo(() => {
    if (!memberId) return [];
    return sessions.filter((s) =>
      canDecideTrainingSession({
        status: s.status,
        actorMemberId: memberId,
        reviewerMemberId: s.intended_reviewer_member_id,
        approverMemberId: s.intended_approver_member_id,
        canManage: false,
      }),
    );
  }, [sessions, memberId]);

  const canDecideSelected = Boolean(
    selected &&
      memberId &&
      canDecideTrainingSession({
        status: selected.status,
        actorMemberId: memberId,
        reviewerMemberId: selected.intended_reviewer_member_id,
        approverMemberId: selected.intended_approver_member_id,
        canManage,
      }),
  );

  const progress = useMemo(() => attendanceConfirmProgress(attendance), [attendance]);

  const editNomineeIds = useMemo(
    () => (modalMode === 'edit' ? attendance.map((a) => a.member_id) : []),
    [modalMode, attendance],
  );

  const sessionFilterKey = `${filterFrom}|${filterTo}|${filterQuery}|${filterInstructor}`;
  const {
    page: sessionPage,
    pageSize: sessionPageSize,
    total: sessionTotal,
    pagedItems: pagedSessions,
    setPage: setSessionPage,
    setPageSize: setSessionPageSize,
  } = useClientPagination(sessions, 20);
  const {
    page: attendancePage,
    pageSize: attendancePageSize,
    total: attendanceTotal,
    pagedItems: pagedAttendance,
    setPage: setAttendancePage,
    setPageSize: setAttendancePageSize,
  } = useClientPagination(attendance, 20);

  useEffect(() => {
    setSessionPage(1);
  }, [sessionFilterKey, setSessionPage]);

  useEffect(() => {
    setAttendancePage(1);
  }, [selectedId, setAttendancePage]);

  const reload = useCallback(async () => {
    if (!organizationId) return;
    setLoading(true);
    try {
      const rows = await listTrainingSessions(organizationId, {
        fromIso: filterFrom ? new Date(`${filterFrom}T00:00:00`).toISOString() : null,
        toIso: filterTo ? new Date(`${filterTo}T23:59:59`).toISOString() : null,
        query: filterQuery,
        instructorMemberId: filterInstructor || null,
      });
      setSessions(rows);
    } catch {
      showErrorToast(TRAINING_COPY.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [organizationId, filterFrom, filterTo, filterQuery, filterInstructor]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const loadAttendance = useCallback(
    async (sessionId: string) => {
      if (!organizationId || !sessionId) {
        setAttendance([]);
        return;
      }
      try {
        const rows = await listAttendanceForSession(organizationId, sessionId);
        setAttendance(rows);
      } catch (err) {
        setAttendance([]);
        showErrorToast(
          err instanceof Error ? err.message : TRAINING_COPY.loadFailed,
        );
      }
    },
    [organizationId],
  );

  useEffect(() => {
    if (!selected) {
      setAttendance([]);
      setDecisionComment('');
      return;
    }
    setDecisionComment(selected.decision_comment ?? '');
    void loadAttendance(selected.id);
  }, [selected, loadAttendance]);

  const memberName = (id: string) => members.find((m) => m.id === id)?.name ?? id.slice(0, 8);

  const resolveInstructorName = (values: TrainingSessionFormValues) => {
    if (values.instructorName.trim()) return values.instructorName.trim();
    if (values.instructorMemberId) return memberName(values.instructorMemberId);
    return null;
  };

  const toWriteInput = (values: TrainingSessionFormValues) => ({
    title: values.title,
    heldAt: values.heldAt,
    courseId: values.courseId || null,
    instructorMemberId: values.instructorMemberId || null,
    instructorName: resolveInstructorName(values),
    location: values.location || null,
    intendedReviewerMemberId: values.reviewerId || null,
    intendedApproverMemberId: values.approverId || null,
    createdBy: memberId,
  });

  const persistFromModal = async (values: TrainingSessionFormValues) => {
    if (!organizationId || !memberId) throw new Error(TRAINING_COPY.noMember);
    if (values.nomineeIds.length === 0) throw new Error(TRAINING_COPY.sessionNeedAttendee);
    const payload = toWriteInput(values);
    let session: TrainingSessionRow;
    if (modalMode === 'create') {
      session = await createTrainingSession(organizationId, payload);
    } else {
      if (!selected) throw new Error(TRAINING_COPY.loadFailed);
      session = await updateTrainingSession(organizationId, selected.id, payload);
    }
    await replaceSessionNominees(session.id, values.nomineeIds);
    return session;
  };

  const openCreate = () => {
    setModalMode('create');
    setModalOpen(true);
  };

  const openEditDraft = () => {
    if (!selected || !canEditSelected) return;
    setModalMode('edit');
    setModalOpen(true);
  };

  const handleSaveDraft = async (values: TrainingSessionFormValues) => {
    setBusy(true);
    try {
      const session = await persistFromModal(values);
      setModalOpen(false);
      setSelectedId(session.id);
      showToast(TRAINING_COPY.saveSuccess, 'success');
      await reload();
      await loadAttendance(session.id);
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : TRAINING_COPY.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (values: TrainingSessionFormValues) => {
    setBusy(true);
    try {
      const session = await persistFromModal(values);
      await submitTrainingSession(session.id);
      setModalOpen(false);
      setSelectedId(session.id);
      showToast(TRAINING_COPY.sessionSubmitSuccess, 'success');
      await reload();
      await loadAttendance(session.id);
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : TRAINING_COPY.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleDecide = async (action: 'approve' | 'reject') => {
    if (!selected) return;
    setBusy(true);
    try {
      await decideTrainingSession(selected.id, action, decisionComment || null);
      showToast(TRAINING_COPY.sessionDecideSuccess, 'success');
      await reload();
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : TRAINING_COPY.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!organizationId || !selected) return;
    const ok = await confirmAction({
      title: '교육 세션 삭제',
      message: TRAINING_COPY.sessionDeleteConfirm,
      confirmText: '삭제',
      isDestructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteTrainingSession(organizationId, selected.id);
      setModalOpen(false);
      setSelectedId(null);
      showToast(TRAINING_COPY.sessionDeleteSuccess, 'success');
      await reload();
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : TRAINING_COPY.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleMarkOutcome = async (
    memberIdToMark: string,
    status: 'ABSENT' | 'EXCUSED',
  ) => {
    if (!selected) return;
    setBusy(true);
    try {
      await setAttendanceOutcome(selected.id, memberIdToMark, status);
      showToast(TRAINING_COPY.saveSuccess, 'success');
      await loadAttendance(selected.id);
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : TRAINING_COPY.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {pendingMine.length > 0 ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
          <p className="text-sm font-semibold text-amber-950">{TRAINING_COPY.sessionPendingMine}</p>
          <ul className="mt-2 space-y-1">
            {pendingMine.map((s) => (
              <li key={s.id}>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0 text-sm text-amber-900 underline"
                  onClick={() => setSelectedId(s.id)}
                >
                  {s.title} · {trainingSessionStatusLabel(s.status)}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-3">
        <FormField label={TRAINING_COPY.filterFrom} className="min-w-[9rem]">
          <input
            type="date"
            className={FORM_CONTROL_CLASS}
            value={filterFrom}
            onChange={(e) => setFilterFrom(e.target.value)}
          />
        </FormField>
        <FormField label={TRAINING_COPY.filterTo} className="min-w-[9rem]">
          <input
            type="date"
            className={FORM_CONTROL_CLASS}
            value={filterTo}
            onChange={(e) => setFilterTo(e.target.value)}
          />
        </FormField>
        <FormField label={TRAINING_COPY.filterQuery} className="min-w-[12rem] flex-1">
          <Input
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={TRAINING_COPY.filterQuery}
          />
        </FormField>
        <FormField label={TRAINING_COPY.filterInstructor} className="min-w-[10rem]">
          <Select
            value={filterInstructor}
            onChange={(e) => setFilterInstructor(e.target.value)}
          >
            <option value="">{TRAINING_COPY.filterInstructorAll}</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </Select>
        </FormField>
        <Button variant="secondary" size="sm" onClick={() => void reload()}>
          {TRAINING_COPY.filterApply}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            setFilterFrom('');
            setFilterTo('');
            setFilterQuery('');
            setFilterInstructor('');
          }}
        >
          {TRAINING_COPY.filterClear}
        </Button>
        <div className="ml-auto flex items-center gap-2">
          {loading ? <InlineBusy label={TRAINING_COPY.loading} /> : null}
          <Button variant="primary" size="sm" onClick={openCreate} disabled={!memberId}>
            {TRAINING_COPY.sessionCreate}
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {sessions.length === 0 ? (
            <div className="p-3">
              <EmptyState title={TRAINING_COPY.sessionsEmpty} />
            </div>
          ) : (
            <div className="space-y-2 p-2">
              <ul className="divide-y divide-slate-100">
                {pagedSessions.map((s) => (
                  <li key={s.id}>
                    <Button
                      type="button"
                      variant="ghost"
                      className={`h-auto w-full justify-start px-3 py-2.5 text-left text-sm font-normal ${
                        selectedId === s.id ? 'bg-slate-100 font-semibold' : ''
                      }`}
                      onClick={() => setSelectedId(s.id)}
                    >
                      <span className="block truncate text-slate-900">{s.title}</span>
                      <span className="text-[11px] text-slate-500">
                        {trainingSessionStatusLabel(s.status)} · {formatAckedAt(s.held_at)}
                      </span>
                    </Button>
                  </li>
                ))}
              </ul>
              <Pagination
                current={sessionPage}
                pageSize={sessionPageSize}
                total={sessionTotal}
                onPageChange={setSessionPage}
                onPageSizeChange={setSessionPageSize}
                hidePageSize
              />
            </div>
          )}
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          {!selected ? (
            <p className="text-sm text-slate-500">{TRAINING_COPY.sessionPickHint}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{selected.title}</h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {trainingSessionStatusLabel(selected.status)} · {formatAckedAt(selected.held_at)}
                    {selected.location ? ` · ${selected.location}` : ''}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {TRAINING_COPY.sessionConfirmProgress}: {progress.confirmed}/{progress.total}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {canEditSelected ? (
                    <Button variant="secondary" size="sm" onClick={openEditDraft}>
                      {TRAINING_COPY.edit}
                    </Button>
                  ) : null}
                  {canAddMissing ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setAddMissingOpen(true)}
                    >
                      {TRAINING_COPY.sessionAddMissingNominees}
                    </Button>
                  ) : null}
                  {selected.status === 'APPROVED' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        void (async () => {
                          try {
                            const rows = await listSessionAttachments(
                              organizationId,
                              selected.id,
                              { includeContent: true },
                            );
                            setPrintAttachments(rows);
                            setPrintOpen(true);
                          } catch (err) {
                            showErrorToast(
                              err instanceof Error ? err.message : TRAINING_COPY.loadFailed,
                            );
                          }
                        })();
                      }}
                    >
                      {TRAINING_COPY.sessionPrint}
                    </Button>
                  ) : null}
                </div>
              </div>
              {!canEditSelected ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {TRAINING_COPY.sessionReadonlyHint}
                </p>
              ) : null}

              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-slate-500">{TRAINING_COPY.sessionInstructorLabel}</dt>
                  <dd className="text-slate-800">
                    {selected.instructor_name?.trim() ||
                      (selected.instructor_member_id
                        ? memberName(selected.instructor_member_id)
                        : '—')}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{TRAINING_COPY.sessionReviewerLabel}</dt>
                  <dd className="text-slate-800">
                    {selected.intended_reviewer_member_id
                      ? memberName(selected.intended_reviewer_member_id)
                      : TRAINING_COPY.sessionPickerNone}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500">{TRAINING_COPY.sessionApproverLabel}</dt>
                  <dd className="text-slate-800">
                    {selected.intended_approver_member_id
                      ? memberName(selected.intended_approver_member_id)
                      : TRAINING_COPY.sessionPickerNone}
                  </dd>
                </div>
              </dl>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <h4 className="text-sm font-semibold text-slate-800">
                  {TRAINING_COPY.sessionAttendanceLabel}
                </h4>
                {attendance.length === 0 ? (
                  <p className="text-xs text-slate-500">{TRAINING_COPY.sessionNeedAttendee}</p>
                ) : (
                  <div className="space-y-2">
                    <ul className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-100 p-2">
                      {pagedAttendance.map((row) => {
                        const confirmed = isAttendanceConfirmed(row);
                        return (
                          <li
                            key={row.id}
                            className="flex flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm"
                          >
                            <span className="flex-1 font-medium text-slate-800">
                              {memberName(row.member_id)}
                            </span>
                            <span
                              className={`text-xs ${
                                confirmed ? 'text-emerald-700' : 'text-amber-700'
                              }`}
                            >
                              {attendanceConfirmLabel(row)}
                              {row.confirmed_at ? ` · ${formatAckedAt(row.confirmed_at)}` : ''}
                            </span>
                            {canManage && !confirmed ? (
                              <div className="flex gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={busy}
                                  onClick={() => void handleMarkOutcome(row.member_id, 'ABSENT')}
                                >
                                  {TRAINING_COPY.attendanceAbsent}
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={busy}
                                  onClick={() => void handleMarkOutcome(row.member_id, 'EXCUSED')}
                                >
                                  {TRAINING_COPY.attendanceExcused}
                                </Button>
                              </div>
                            ) : null}
                          </li>
                        );
                      })}
                    </ul>
                    <Pagination
                      current={attendancePage}
                      pageSize={attendancePageSize}
                      total={attendanceTotal}
                      onPageChange={setAttendancePage}
                      onPageSizeChange={setAttendancePageSize}
                      hidePageSize
                    />
                  </div>
                )}
              </div>

              <TrainingSessionAttachmentsPanel
                organizationId={organizationId}
                sessionId={selected.id}
                canEdit={canAttach}
                uploadedBy={memberId}
              />

              {canDecideSelected ? (
                <div className="space-y-2 border-t border-slate-100 pt-3">
                  <FormField label={TRAINING_COPY.sessionDecisionComment}>
                    <textarea
                      className={`${FORM_CONTROL_CLASS} min-h-[4rem]`}
                      value={decisionComment}
                      onChange={(e) => setDecisionComment(e.target.value)}
                    />
                  </FormField>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="primary"
                      disabled={busy}
                      onClick={() => void handleDecide('approve')}
                    >
                      {TRAINING_COPY.sessionApprove}
                    </Button>
                    <Button
                      variant="ghost"
                      disabled={busy}
                      onClick={() => void handleDecide('reject')}
                    >
                      {TRAINING_COPY.sessionReject}
                    </Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>

      <TrainingSessionFormModal
        isOpen={modalOpen}
        mode={modalMode}
        busy={busy}
        organizationId={organizationId}
        members={members}
        courses={courses}
        initial={modalMode === 'edit' ? selected : null}
        initialNomineeIds={editNomineeIds}
        onClose={() => setModalOpen(false)}
        onSaveDraft={handleSaveDraft}
        onSubmit={handleSubmit}
        onDelete={modalMode === 'edit' ? handleDelete : undefined}
      />

      <OrgTreeMemberPickerModal
        isOpen={addMissingOpen}
        organizationId={organizationId}
        value={lockedNomineeIds}
        lockedIds={lockedNomineeIds}
        title={TRAINING_COPY.sessionAddMissingNominees}
        onClose={() => setAddMissingOpen(false)}
        onConfirm={(ids) => {
          void (async () => {
            if (!selected) return;
            const toAdd = filterNewMemberIds(ids, lockedNomineeIds);
            if (toAdd.length === 0) {
              setAddMissingOpen(false);
              return;
            }
            setBusy(true);
            try {
              await addSessionNominees(selected.id, toAdd);
              const rows = await listAttendanceForSession(organizationId, selected.id);
              setAttendance(rows);
              setAddMissingOpen(false);
              showToast(TRAINING_COPY.sessionAddMissingSuccess, 'success');
            } catch (err) {
              showErrorToast(err instanceof Error ? err.message : TRAINING_COPY.saveFailed);
            } finally {
              setBusy(false);
            }
          })();
        }}
      />

      {selected ? (
        <TrainingSessionPrintView
          isOpen={printOpen}
          onClose={() => setPrintOpen(false)}
          session={selected}
          attendance={attendance}
          attachments={printAttachments}
          members={members}
        />
      ) : null}
    </div>
  );
};
