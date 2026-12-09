import React, { useEffect, useMemo, useState } from 'react';
import { confirmAction } from '@/shared/feedback/uiFeedback';
import { X } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { FORM_CONTROL_CLASS, FormField } from '@/shared/components/ui/FormField';
import { Modal } from '@/shared/components/ui/Modal';
import { OrgTreeMemberPickerModal } from '@/shared/components/org/OrgTreeMemberPickerModal';
import { nextStatusAfterSubmit } from '../domain/trainingAckEngine';
import type { TrainingCourseRow, TrainingSessionRow } from '../trainingAckTypes';
import type { TrainingOption } from './trainingManageLoaders';
import { TRAINING_COPY } from './trainingUiCopy';

export type TrainingSessionFormValues = {
  title: string;
  heldAt: string;
  instructorMemberId: string;
  instructorName: string;
  location: string;
  courseId: string;
  reviewerId: string;
  approverId: string;
  nomineeIds: string[];
};

type Props = {
  isOpen: boolean;
  mode: 'create' | 'edit';
  busy: boolean;
  organizationId: string;
  members: TrainingOption[];
  courses: TrainingCourseRow[];
  initial?: TrainingSessionRow | null;
  initialNomineeIds?: string[];
  onClose: () => void;
  onSaveDraft: (values: TrainingSessionFormValues) => Promise<void>;
  onSubmit: (values: TrainingSessionFormValues) => Promise<void>;
  onDelete?: () => Promise<void>;
};

function toLocalInputValue(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const TrainingSessionFormModal: React.FC<Props> = ({
  isOpen,
  mode,
  busy,
  organizationId,
  members,
  courses,
  initial,
  initialNomineeIds = [],
  onClose,
  onSaveDraft,
  onSubmit,
  onDelete,
}) => {
  const [title, setTitle] = useState('');
  const [heldAt, setHeldAt] = useState(() => toLocalInputValue(new Date().toISOString()));
  const [instructorMemberId, setInstructorMemberId] = useState('');
  const [instructorName, setInstructorName] = useState('');
  const [location, setLocation] = useState('');
  const [courseId, setCourseId] = useState('');
  const [reviewerId, setReviewerId] = useState('');
  const [approverId, setApproverId] = useState('');
  const [nomineeIds, setNomineeIds] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [formError, setFormError] = useState('');

  const initialId = initial?.id ?? null;
  const nomineeKey = initialNomineeIds.join(',');

  useEffect(() => {
    if (!isOpen) return;
    if (mode === 'edit' && initial) {
      setTitle(initial.title);
      setHeldAt(toLocalInputValue(initial.held_at));
      setInstructorMemberId(initial.instructor_member_id ?? '');
      setInstructorName(initial.instructor_name ?? '');
      setLocation(initial.location ?? '');
      setCourseId(initial.course_id ?? '');
      setReviewerId(initial.intended_reviewer_member_id ?? '');
      setApproverId(initial.intended_approver_member_id ?? '');
      setNomineeIds(initialNomineeIds);
    } else {
      setTitle('');
      setHeldAt(toLocalInputValue(new Date().toISOString()));
      setInstructorMemberId('');
      setInstructorName('');
      setLocation('');
      setCourseId('');
      setReviewerId('');
      setApproverId('');
      setNomineeIds([]);
    }
    setPickerOpen(false);
    setDirty(false);
    setFormError('');
    // initialNomineeIds는 join 키로 안정화 — 매 렌더 새 배열로 폼이 리셋되지 않게 함
    // eslint-disable-next-line react-hooks/exhaustive-deps -- initialId/nomineeKey
  }, [isOpen, mode, initialId, nomineeKey]);

  const markDirty = () => setDirty(true);

  const nomineeLabels = useMemo(() => {
    const byId = new Map(members.map((m) => [m.id, m.name]));
    return nomineeIds.map((id) => ({ id, name: byId.get(id) ?? id.slice(0, 8) }));
  }, [members, nomineeIds]);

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

  const buildValues = (): TrainingSessionFormValues => ({
    title,
    heldAt,
    instructorMemberId,
    instructorName,
    location,
    courseId,
    reviewerId,
    approverId,
    nomineeIds,
  });

  const validate = (): string | null => {
    if (!title.trim()) return '교육 주제를 입력해 주세요.';
    if (!heldAt) return '실시 일시를 입력해 주세요.';
    if (nomineeIds.length === 0) return TRAINING_COPY.sessionNeedAttendee;
    const route = nextStatusAfterSubmit({
      reviewerMemberId: reviewerId || null,
      approverMemberId: approverId || null,
    });
    if (route.ok === false) return route.reason;
    return null;
  };

  const handleSaveDraft = async () => {
    const err = validate();
    if (err) {
      setFormError(err);
      return;
    }
    setFormError('');
    await onSaveDraft(buildValues());
  };

  const handleSubmit = async () => {
    const err = validate();
    if (err) {
      setFormError(err);
      return;
    }
    setFormError('');
    await onSubmit(buildValues());
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        mode === 'create'
          ? TRAINING_COPY.sessionModalCreateTitle
          : TRAINING_COPY.sessionModalEditTitle
      }
      maxWidth="2xl"
      intent="form"
      dirty={dirty}
      confirmClose={(proceed) => {
        void confirmAction({
          title: '작성 취소',
          message: '작성 중인 내용이 있습니다. 닫을까요?',
          confirmText: '닫기',
        }).then((ok) => {
          if (ok) proceed();
        });
      }}
      footer={
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={busy} onClick={() => void handleSaveDraft()}>
            {TRAINING_COPY.sessionSaveDraft}
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void handleSubmit()}>
            {submitLabel}
          </Button>
          {mode === 'edit' && onDelete ? (
            <Button variant="ghost" disabled={busy} onClick={() => void onDelete()}>
              {TRAINING_COPY.sessionDelete}
            </Button>
          ) : null}
          <Button variant="ghost" disabled={busy} onClick={onClose}>
            {TRAINING_COPY.close}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {formError ? (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800">{formError}</p>
        ) : null}
        <FormField label={TRAINING_COPY.sessionTitleLabel}>
          <input
            className={FORM_CONTROL_CLASS}
            value={title}
            onChange={(e) => {
              markDirty();
              setTitle(e.target.value);
            }}
            placeholder={TRAINING_COPY.sessionTitlePlaceholder}
          />
        </FormField>
        <FormField label={TRAINING_COPY.sessionHeldAtLabel}>
          <input
            type="datetime-local"
            className={FORM_CONTROL_CLASS}
            value={heldAt}
            onChange={(e) => {
              markDirty();
              setHeldAt(e.target.value);
            }}
          />
        </FormField>
        <div className="grid gap-3 sm:grid-cols-2">
          <FormField label={TRAINING_COPY.sessionInstructorLabel}>
            <select
              className={FORM_CONTROL_CLASS}
              value={instructorMemberId}
              onChange={(e) => {
                markDirty();
                setInstructorMemberId(e.target.value);
              }}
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
              onChange={(e) => {
                markDirty();
                setInstructorName(e.target.value);
              }}
            />
          </FormField>
        </div>
        <FormField label={TRAINING_COPY.sessionLocationLabel}>
          <input
            className={FORM_CONTROL_CLASS}
            value={location}
            onChange={(e) => {
              markDirty();
              setLocation(e.target.value);
            }}
            placeholder={TRAINING_COPY.sessionLocationPlaceholder}
          />
        </FormField>
        <FormField label={TRAINING_COPY.sessionCourseLinkLabel}>
          <select
            className={FORM_CONTROL_CLASS}
            value={courseId}
            onChange={(e) => {
              markDirty();
              setCourseId(e.target.value);
            }}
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
              onChange={(e) => {
                markDirty();
                setReviewerId(e.target.value);
              }}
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
              onChange={(e) => {
                markDirty();
                setApproverId(e.target.value);
              }}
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
          <Button type="button" variant="outline" onClick={() => setPickerOpen(true)}>
            {TRAINING_COPY.sessionPickNominees}
          </Button>
          {nomineeLabels.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {nomineeLabels.map((n) => (
                <span
                  key={n.id}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                >
                  {n.name}
                  <button
                    type="button"
                    className="rounded p-0.5 hover:bg-slate-200"
                    onClick={() => {
                      markDirty();
                      setNomineeIds((prev) => prev.filter((id) => id !== n.id));
                    }}
                    aria-label={`${n.name} 해제`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          <p className="text-xs text-slate-500">
            {TRAINING_COPY.sessionConfirmProgress}: {nomineeIds.length}명 지명
          </p>
        </div>
      </div>

      <OrgTreeMemberPickerModal
        isOpen={pickerOpen}
        organizationId={organizationId}
        value={nomineeIds}
        title={TRAINING_COPY.sessionPickNominees}
        onClose={() => setPickerOpen(false)}
        onConfirm={(ids) => {
          markDirty();
          setNomineeIds(ids);
          setPickerOpen(false);
        }}
      />
    </Modal>
  );
};
