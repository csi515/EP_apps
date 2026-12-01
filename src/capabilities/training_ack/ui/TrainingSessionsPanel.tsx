import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { showErrorToast, showToast } from '@/shared/feedback/uiFeedback';
import { Button } from '@/shared/components/ui/Button';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { FORM_CONTROL_CLASS, FormField } from '@/shared/components/ui/FormField';
import { InlineBusy } from '@/shared/components/ui/Skeleton';
import {
  attendanceStatusLabel,
  canDecideTrainingSession,
  formatAckedAt,
  nextStatusAfterSubmit,
  trainingSessionStatusLabel,
  type TrainingAttendanceStatus,
} from '../domain/trainingAckEngine';
import type { TrainingCourseRow } from '../trainingAckTypes';
import {
  createTrainingSession,
  decideTrainingSession,
  deleteTrainingSession,
  listAttendanceForSession,
  listTrainingSessions,
  replaceTrainingAttendance,
  submitTrainingSession,
  updateTrainingSession,
  type TrainingSessionRow,
} from '../trainingSessionService';
import type { TrainingOption } from './trainingManageLoaders';
import { TRAINING_COPY } from './trainingUiCopy';

type AttendanceDraft = {
  memberId: string;
  status: TrainingAttendanceStatus;
};

type Props = {
  organizationId: string;
  memberId: string | null;
  canManage: boolean;
  members: TrainingOption[];
  courses: TrainingCourseRow[];
};

function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const TrainingSessionsPanel: React.FC<Props> = ({
  organizationId,
  memberId,
  canManage,
  members,
  courses,
}) => {
  const [sessions, setSessions] = useState<TrainingSessionRow[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const [title, setTitle] = useState('');
  const [heldAt, setHeldAt] = useState(() => toLocalInputValue(new Date().toISOString()));
  const [instructorMemberId, setInstructorMemberId] = useState('');
  const [instructorName, setInstructorName] = useState('');
  const [location, setLocation] = useState('');
  const [courseId, setCourseId] = useState('');
  const [reviewerId, setReviewerId] = useState('');
  const [approverId, setApproverId] = useState('');
  const [attendance, setAttendance] = useState<AttendanceDraft[]>([]);
  const [decisionComment, setDecisionComment] = useState('');

  const [filterFrom, setFilterFrom] = useState('');
  const [filterTo, setFilterTo] = useState('');
  const [filterQuery, setFilterQuery] = useState('');
  const [filterInstructor, setFilterInstructor] = useState('');

  const selected = useMemo(
    () => sessions.find((s) => s.id === selectedId) ?? null,
    [sessions, selectedId],
  );

  const editable = Boolean(
    creating ||
      (selected &&
        selected.status === 'DRAFT' &&
        (canManage || (memberId && selected.created_by === memberId))),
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

  const submitLabel = useMemo(() => {
    const next = nextStatusAfterSubmit({
      reviewerMemberId: reviewerId || null,
      approverMemberId: approverId || null,
    });
    if (!next.ok) return TRAINING_COPY.sessionSubmit;
    return next.status === 'APPROVED'
      ? TRAINING_COPY.sessionSubmitInstant
      : TRAINING_COPY.sessionSubmit;
  }, [reviewerId, approverId]);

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

  const resetForm = (next?: TrainingSessionRow | null) => {
    if (!next) {
      setTitle('');
      setHeldAt(toLocalInputValue(new Date().toISOString()));
      setInstructorMemberId('');
      setInstructorName('');
      setLocation('');
      setCourseId('');
      setReviewerId('');
      setApproverId('');
      setAttendance([]);
      setDecisionComment('');
      return;
    }
    setTitle(next.title);
    setHeldAt(toLocalInputValue(next.held_at));
    setInstructorMemberId(next.instructor_member_id ?? '');
    setInstructorName(next.instructor_name ?? '');
    setLocation(next.location ?? '');
    setCourseId(next.course_id ?? '');
    setReviewerId(next.intended_reviewer_member_id ?? '');
    setApproverId(next.intended_approver_member_id ?? '');
    setDecisionComment(next.decision_comment ?? '');
  };

  useEffect(() => {
    if (creating) {
      resetForm(null);
      return;
    }
    if (!selected) {
      resetForm(null);
      return;
    }
    resetForm(selected);
    void listAttendanceForSession(organizationId, selected.id)
      .then((rows) =>
        setAttendance(rows.map((r) => ({ memberId: r.member_id, status: r.status }))),
      )
      .catch(() => setAttendance([]));
  }, [selected, creating, organizationId]);

  const openCreate = () => {
    setCreating(true);
    setSelectedId(null);
  };

  const memberName = (id: string) => members.find((m) => m.id === id)?.name ?? id.slice(0, 8);

  const toggleMember = (id: string) => {
    setAttendance((prev) => {
      if (prev.some((p) => p.memberId === id)) {
        return prev.filter((p) => p.memberId !== id);
      }
      return [...prev, { memberId: id, status: 'PRESENT' }];
    });
  };

  const setStatus = (id: string, status: TrainingAttendanceStatus) => {
    setAttendance((prev) =>
      prev.map((row) => (row.memberId === id ? { ...row, status } : row)),
    );
  };

  const resolveInstructorName = () => {
    if (instructorName.trim()) return instructorName.trim();
    if (instructorMemberId) return memberName(instructorMemberId);
    return null;
  };

  const buildWriteInput = () => ({
    title,
    heldAt,
    courseId: courseId || null,
    instructorMemberId: instructorMemberId || null,
    instructorName: resolveInstructorName(),
    location: location || null,
    intendedReviewerMemberId: reviewerId || null,
    intendedApproverMemberId: approverId || null,
    createdBy: memberId,
  });

  const persistDraft = async () => {
    if (!organizationId || !memberId) throw new Error(TRAINING_COPY.noMember);
    if (attendance.length === 0) throw new Error(TRAINING_COPY.sessionNeedAttendee);
    const payload = buildWriteInput();
    let session = selected;
    if (creating || !session) {
      session = await createTrainingSession(organizationId, payload);
    } else {
      session = await updateTrainingSession(organizationId, session.id, payload);
    }
    await replaceTrainingAttendance(
      session.id,
      attendance.map((row) => ({ memberId: row.memberId, status: row.status })),
    );
    return session;
  };

  const handleSaveDraft = async () => {
    setBusy(true);
    try {
      const session = await persistDraft();
      setCreating(false);
      setSelectedId(session.id);
      showToast(TRAINING_COPY.saveSuccess, 'success');
      await reload();
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : TRAINING_COPY.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async () => {
    setBusy(true);
    try {
      const session = await persistDraft();
      await submitTrainingSession(session.id);
      setCreating(false);
      setSelectedId(session.id);
      showToast(TRAINING_COPY.sessionSubmitSuccess, 'success');
      await reload();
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
    if (!window.confirm(TRAINING_COPY.sessionDeleteConfirm)) return;
    setBusy(true);
    try {
      await deleteTrainingSession(organizationId, selected.id);
      setSelectedId(null);
      setCreating(false);
      showToast(TRAINING_COPY.sessionDeleteSuccess, 'success');
      await reload();
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : TRAINING_COPY.saveFailed);
    } finally {
      setBusy(false);
    }
  };

  const editing = creating || Boolean(selected);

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
                  onClick={() => {
                    setCreating(false);
                    setSelectedId(s.id);
                  }}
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
          <input
            className={FORM_CONTROL_CLASS}
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder={TRAINING_COPY.filterQuery}
          />
        </FormField>
        <FormField label={TRAINING_COPY.filterInstructor} className="min-w-[10rem]">
          <select
            className={FORM_CONTROL_CLASS}
            value={filterInstructor}
            onChange={(e) => setFilterInstructor(e.target.value)}
          >
            <option value="">{TRAINING_COPY.filterInstructorAll}</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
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
          <Button variant="primary" size="sm" onClick={openCreate}>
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
            <ul className="divide-y divide-slate-100">
              {sessions.map((s) => (
                <li key={s.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className={`h-auto w-full justify-start px-3 py-2.5 text-left text-sm font-normal ${
                      selectedId === s.id && !creating ? 'bg-slate-100 font-semibold' : ''
                    }`}
                    onClick={() => {
                      setCreating(false);
                      setSelectedId(s.id);
                    }}
                  >
                    <span className="block truncate text-slate-900">{s.title}</span>
                    <span className="text-[11px] text-slate-500">
                      {trainingSessionStatusLabel(s.status)} · {formatAckedAt(s.held_at)}
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
          {!editing ? (
            <p className="text-sm text-slate-500">{TRAINING_COPY.pickCourseHint}</p>
          ) : (
            <>
              {!editable && selected ? (
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  {TRAINING_COPY.sessionReadonlyHint} · {trainingSessionStatusLabel(selected.status)}
                </p>
              ) : null}
              <FormField label={TRAINING_COPY.sessionTitleLabel}>
                <input
                  className={FORM_CONTROL_CLASS}
                  value={title}
                  disabled={!editable}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={TRAINING_COPY.sessionTitlePlaceholder}
                />
              </FormField>
              <FormField label={TRAINING_COPY.sessionHeldAtLabel}>
                <input
                  type="datetime-local"
                  className={FORM_CONTROL_CLASS}
                  value={heldAt}
                  disabled={!editable}
                  onChange={(e) => setHeldAt(e.target.value)}
                />
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label={TRAINING_COPY.sessionInstructorLabel}>
                  <select
                    className={FORM_CONTROL_CLASS}
                    value={instructorMemberId}
                    disabled={!editable}
                    onChange={(e) => setInstructorMemberId(e.target.value)}
                  >
                    <option value="">{TRAINING_COPY.sessionInstructorPick}</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label={TRAINING_COPY.sessionInstructorNameLabel}>
                  <input
                    className={FORM_CONTROL_CLASS}
                    value={instructorName}
                    disabled={!editable}
                    onChange={(e) => setInstructorName(e.target.value)}
                  />
                </FormField>
              </div>
              <FormField label={TRAINING_COPY.sessionLocationLabel}>
                <input
                  className={FORM_CONTROL_CLASS}
                  value={location}
                  disabled={!editable}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder={TRAINING_COPY.sessionLocationPlaceholder}
                />
              </FormField>
              <FormField label={TRAINING_COPY.sessionCourseLinkLabel}>
                <select
                  className={FORM_CONTROL_CLASS}
                  value={courseId}
                  disabled={!editable}
                  onChange={(e) => setCourseId(e.target.value)}
                >
                  <option value="">{TRAINING_COPY.sessionCourseNone}</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title}
                    </option>
                  ))}
                </select>
              </FormField>
              <div className="grid gap-3 sm:grid-cols-2">
                <FormField label={TRAINING_COPY.sessionReviewerLabel}>
                  <select
                    className={FORM_CONTROL_CLASS}
                    value={reviewerId}
                    disabled={!editable}
                    onChange={(e) => setReviewerId(e.target.value)}
                  >
                    <option value="">{TRAINING_COPY.sessionPickerNone}</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField label={TRAINING_COPY.sessionApproverLabel}>
                  <select
                    className={FORM_CONTROL_CLASS}
                    value={approverId}
                    disabled={!editable}
                    onChange={(e) => setApproverId(e.target.value)}
                  >
                    <option value="">{TRAINING_COPY.sessionPickerNone}</option>
                    {members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </FormField>
              </div>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <h3 className="text-sm font-semibold text-slate-800">
                  {TRAINING_COPY.sessionAttendanceLabel}
                </h3>
                <p className="text-xs text-slate-500">{TRAINING_COPY.sessionAttendanceHint}</p>
                <ul className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-100 p-2">
                  {members.map((m) => {
                    const row = attendance.find((a) => a.memberId === m.id);
                    return (
                      <li
                        key={m.id}
                        className="flex flex-wrap items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-slate-50"
                      >
                        <label className="inline-flex min-h-11 flex-1 items-center gap-2">
                          <input
                            type="checkbox"
                            checked={Boolean(row)}
                            disabled={!editable}
                            onChange={() => toggleMember(m.id)}
                          />
                          <span>{m.name}</span>
                        </label>
                        {row ? (
                          <select
                            className="h-11 rounded-lg border border-slate-200 px-2 text-xs"
                            value={row.status}
                            disabled={!editable}
                            onChange={(e) =>
                              setStatus(m.id, e.target.value as TrainingAttendanceStatus)
                            }
                          >
                            <option value="PRESENT">{TRAINING_COPY.attendancePresent}</option>
                            <option value="ABSENT">{TRAINING_COPY.attendanceAbsent}</option>
                            <option value="EXCUSED">{TRAINING_COPY.attendanceExcused}</option>
                          </select>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
                {attendance.length > 0 ? (
                  <p className="text-xs text-slate-500">
                    {attendance
                      .map((a) => `${memberName(a.memberId)}(${attendanceStatusLabel(a.status)})`)
                      .join(', ')}
                  </p>
                ) : null}
              </div>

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

              {editable ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" disabled={busy} onClick={() => void handleSaveDraft()}>
                    {TRAINING_COPY.sessionSaveDraft}
                  </Button>
                  <Button variant="primary" disabled={busy} onClick={() => void handleSubmit()}>
                    {submitLabel}
                  </Button>
                  {selected && !creating ? (
                    <Button variant="ghost" disabled={busy} onClick={() => void handleDelete()}>
                      {TRAINING_COPY.sessionDelete}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
