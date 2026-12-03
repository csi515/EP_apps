import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { showErrorToast, showToast } from '@/shared/feedback/uiFeedback';
import { Button, PageHeader } from '@/shared/components/ui';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Pagination } from '@/shared/components/ui/Pagination';
import { InlineBusy } from '@/shared/components/ui/Skeleton';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { useClientPagination } from '@/shared/hooks/useClientPagination';
import {
  attendanceConfirmLabel,
  attendanceStatusLabel,
  canConfirmSessionAttendance,
  formatAckedAt,
  isAckCurrent,
  isAttendanceConfirmed,
  needsReAck,
  trainingStatusLabel,
} from '../domain/trainingAckEngine';
import {
  acknowledgeTrainingCourse,
  listMyTrainingCourses,
  type MyTrainingCourse,
} from '../trainingAckService';
import {
  confirmMySessionAttendance,
  listMyTrainingAttendance,
  type MyTrainingAttendance,
} from '../trainingSessionService';
import { TRAINING_COPY } from './trainingUiCopy';

export const TrainingMyView: React.FC = () => {
  const { currentOrganization, selectedMembership } = useOrganization();
  const orgId = currentOrganization?.id ?? '';
  const memberId = selectedMembership?.id ?? null;

  const [courses, setCourses] = useState<MyTrainingCourse[]>([]);
  const [attendance, setAttendance] = useState<MyTrainingAttendance[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    if (!orgId || !memberId) {
      setCourses([]);
      setAttendance([]);
      return;
    }
    setLoading(true);
    try {
      const [rows, mine] = await Promise.all([
        listMyTrainingCourses(orgId, memberId),
        listMyTrainingAttendance(orgId, memberId),
      ]);
      setCourses(rows);
      setAttendance(mine);
    } catch {
      showErrorToast(TRAINING_COPY.loadFailed);
    } finally {
      setLoading(false);
    }
  }, [orgId, memberId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const selected = courses.find((c) => c.id === selectedId) ?? null;

  const pendingConfirm = useMemo(() => {
    if (!memberId) return [];
    return attendance.filter((row) =>
      canConfirmSessionAttendance({
        actorMemberId: memberId,
        nominatedMemberId: row.member_id,
        confirmedAt: row.confirmed_at,
        sessionStatus: row.session_status,
      }),
    );
  }, [attendance, memberId]);

  const historyRows = useMemo(
    () => attendance.filter((row) => isAttendanceConfirmed(row) || row.status !== 'PRESENT'),
    [attendance],
  );

  const pendingPager = useClientPagination(pendingConfirm, 20);
  const coursesPager = useClientPagination(courses, 20);
  const historyPager = useClientPagination(historyRows, 20);

  const handleAck = async (isReAck: boolean) => {
    if (!orgId || !memberId || !selected) return;
    setBusy(true);
    try {
      const row = await acknowledgeTrainingCourse(orgId, selected.id, memberId, {
        userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : null,
      });
      setCourses((prev) =>
        prev.map((c) => (c.id === selected.id ? { ...c, acknowledgment: row } : c)),
      );
      showToast(isReAck ? TRAINING_COPY.reAckSuccess : TRAINING_COPY.ackSuccess, 'success');
    } catch (err) {
      showErrorToast(err instanceof Error ? err.message : TRAINING_COPY.ackFailed);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmAttendance = async (sessionId: string) => {
    setBusy(true);
    try {
      await confirmMySessionAttendance(
        sessionId,
        typeof navigator !== 'undefined' ? navigator.userAgent : null,
      );
      showToast(TRAINING_COPY.sessionConfirmSuccess, 'success');
      await reload();
    } catch (err) {
      showErrorToast(
        err instanceof Error ? err.message : TRAINING_COPY.sessionConfirmFailed,
      );
    } finally {
      setBusy(false);
    }
  };

  if (!memberId) {
    return (
      <WorkPageFrame title={TRAINING_COPY.tabMine} width="form">
        <p className="text-sm text-slate-600">{TRAINING_COPY.noMember}</p>
      </WorkPageFrame>
    );
  }

  if (selected) {
    const ack = selected.acknowledgment;
    const ackCurrent = isAckCurrent(
      ack ? { courseRevision: ack.course_revision } : null,
      selected.revision,
    );
    const reAck = needsReAck(
      ack ? { courseRevision: ack.course_revision } : null,
      selected.revision,
    );
    return (
      <WorkPageFrame width="form">
        <div className="space-y-4">
          <PageHeader
            title={selected.title}
            description={`${TRAINING_COPY.statusLabel}: ${trainingStatusLabel(selected.status)}${
              selected.revision > 1 ? ` · r${selected.revision}` : ''
            }`}
            actions={
              <Button variant="outline" size="sm" onClick={() => setSelectedId(null)}>
                {TRAINING_COPY.backToList}
              </Button>
            }
          />
          <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-800">
            {selected.body}
          </div>
          {ackCurrent ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
              <p className="font-semibold">{TRAINING_COPY.ackDone}</p>
              <p className="mt-1">
                {TRAINING_COPY.ackAtLabel}: {formatAckedAt(ack!.acked_at)}
              </p>
            </div>
          ) : reAck && selected.status === 'published' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <p className="font-semibold">{TRAINING_COPY.reAckNeeded}</p>
                {ack ? (
                  <p className="mt-1 text-xs">
                    {TRAINING_COPY.ackAtLabel} (이전): {formatAckedAt(ack.acked_at)} · r
                    {ack.course_revision}
                  </p>
                ) : null}
              </div>
              <Button variant="primary" disabled={busy} onClick={() => void handleAck(true)}>
                {TRAINING_COPY.reAckButton}
              </Button>
            </div>
          ) : selected.status === 'published' ? (
            <Button variant="primary" disabled={busy} onClick={() => void handleAck(false)}>
              {TRAINING_COPY.ackButton}
            </Button>
          ) : (
            <p className="text-sm text-slate-500">{TRAINING_COPY.closedCourse}</p>
          )}
        </div>
      </WorkPageFrame>
    );
  }

  return (
    <WorkPageFrame width="form">
      <PageHeader title={TRAINING_COPY.tabMine} description={TRAINING_COPY.sessionConfirmClickHint} />
      {loading ? (
        <InlineBusy label={TRAINING_COPY.loading} />
      ) : (
        <div className="space-y-6">
          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-800">
              {TRAINING_COPY.myConfirmPendingTitle}
            </h2>
            <p className="text-xs text-slate-500">{TRAINING_COPY.sessionConfirmClickHint}</p>
            {pendingConfirm.length === 0 ? (
              <EmptyState title={TRAINING_COPY.myConfirmPendingEmpty} />
            ) : (
              <div className="space-y-2">
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {pendingPager.pagedItems.map((row) => (
                    <li
                      key={row.id}
                      className="flex flex-wrap items-center gap-3 px-4 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-slate-900">{row.session_title}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {TRAINING_COPY.heldAtCol}: {formatAckedAt(row.held_at)} ·{' '}
                          {TRAINING_COPY.instructorCol}: {row.instructor_label}
                        </p>
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleConfirmAttendance(row.session_id)}
                      >
                        {TRAINING_COPY.sessionConfirmButton}
                      </Button>
                    </li>
                  ))}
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
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-800">{TRAINING_COPY.tabMine}</h2>
            {courses.length === 0 ? (
              <EmptyState title={TRAINING_COPY.emptyMine} />
            ) : (
              <div className="space-y-2">
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {coursesPager.pagedItems.map((c) => {
                    const ack = c.acknowledgment;
                    const current = isAckCurrent(
                      ack ? { courseRevision: ack.course_revision } : null,
                      c.revision,
                    );
                    const stale = needsReAck(
                      ack ? { courseRevision: ack.course_revision } : null,
                      c.revision,
                    );
                    let subtitle = trainingStatusLabel(c.status);
                    if (current && ack) {
                      subtitle = `${TRAINING_COPY.ackDone} · ${formatAckedAt(ack.acked_at)}`;
                    } else if (stale) {
                      subtitle = TRAINING_COPY.reAckNeeded;
                    }
                    return (
                      <li key={c.id}>
                        <Button
                          type="button"
                          variant="ghost"
                          className="h-auto w-full flex-col items-start gap-1 px-4 py-3 text-left font-normal"
                          onClick={() => setSelectedId(c.id)}
                        >
                          <span className="text-sm font-semibold text-slate-900">{c.title}</span>
                          <span className={`text-xs ${stale ? 'text-amber-700' : 'text-slate-500'}`}>
                            {subtitle}
                          </span>
                        </Button>
                      </li>
                    );
                  })}
                </ul>
                <Pagination
                  current={coursesPager.page}
                  pageSize={coursesPager.pageSize}
                  total={coursesPager.total}
                  onPageChange={coursesPager.setPage}
                  onPageSizeChange={coursesPager.setPageSize}
                />
              </div>
            )}
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-semibold text-slate-800">{TRAINING_COPY.myAttendanceTitle}</h2>
            {historyRows.length === 0 ? (
              <EmptyState title={TRAINING_COPY.myAttendanceEmpty} />
            ) : (
              <div className="space-y-2">
                <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  {historyPager.pagedItems.map((row) => (
                    <li key={row.id} className="px-4 py-3">
                      <p className="text-sm font-semibold text-slate-900">{row.session_title}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {TRAINING_COPY.heldAtCol}: {formatAckedAt(row.held_at)} ·{' '}
                        {TRAINING_COPY.instructorCol}: {row.instructor_label} ·{' '}
                        {TRAINING_COPY.attendanceStatusCol}:{' '}
                        {isAttendanceConfirmed(row)
                          ? `${attendanceConfirmLabel(row)}${
                              row.confirmed_at ? ` · ${formatAckedAt(row.confirmed_at)}` : ''
                            }`
                          : attendanceStatusLabel(row.status)}
                      </p>
                    </li>
                  ))}
                </ul>
                <Pagination
                  current={historyPager.page}
                  pageSize={historyPager.pageSize}
                  total={historyPager.total}
                  onPageChange={historyPager.setPage}
                  onPageSizeChange={historyPager.setPageSize}
                />
              </div>
            )}
          </section>
        </div>
      )}
    </WorkPageFrame>
  );
};
