/**
 * 교육관리(training_ack) 순수 도메인
 * — 부서/개인 배정, 게시 상태, 이수 확인(acked_at)·재이수 규칙
 */

export type TrainingCourseStatus = 'draft' | 'published' | 'closed';

export type TrainingAssigneeTarget = {
  departmentId?: string | null;
  memberId?: string | null;
};

export function isMemberAssignedToCourse(
  assignees: TrainingAssigneeTarget[],
  memberId: string,
  memberDepartmentIds: readonly string[],
): boolean {
  if (!memberId) return false;
  const deptSet = new Set(memberDepartmentIds.filter(Boolean));
  return assignees.some((a) => {
    if (a.memberId && a.memberId === memberId) return true;
    if (a.departmentId && deptSet.has(a.departmentId)) return true;
    return false;
  });
}

/** 현재 교육 개정에 대한 이수가 유효한지 */
export function isAckCurrent(
  ack: { courseRevision: number } | null | undefined,
  courseRevision: number,
): boolean {
  return Boolean(ack && ack.courseRevision >= courseRevision);
}

/** 이수는 있으나 개정이 올라가서 재이수가 필요한지 */
export function needsReAck(
  ack: { courseRevision: number } | null | undefined,
  courseRevision: number,
): boolean {
  return Boolean(ack && ack.courseRevision < courseRevision);
}

export function canAcknowledgeCourse(input: {
  status: TrainingCourseStatus;
  assigned: boolean;
  ack: { courseRevision: number } | null | undefined;
  courseRevision: number;
}): { ok: boolean; reason?: string } {
  if (input.status !== 'published') {
    return { ok: false, reason: '게시된 교육만 이수 확인할 수 있습니다.' };
  }
  if (!input.assigned) {
    return { ok: false, reason: '배정된 교육만 이수 확인할 수 있습니다.' };
  }
  if (isAckCurrent(input.ack, input.courseRevision)) {
    return { ok: false, reason: '이미 이수 확인했습니다.' };
  }
  return { ok: true };
}

export function validateTrainingCourseDraft(input: {
  title: string;
  body: string;
}): { ok: boolean; reason?: string } {
  if (!input.title.trim()) return { ok: false, reason: '교육 제목을 입력해 주세요.' };
  if (!input.body.trim()) return { ok: false, reason: '교육 내용을 입력해 주세요.' };
  return { ok: true };
}

export function validateAssignees(
  assignees: TrainingAssigneeTarget[],
): { ok: boolean; reason?: string } {
  if (assignees.length === 0) {
    return { ok: false, reason: '부서 또는 개인 배정을 1건 이상 지정해 주세요.' };
  }
  for (const a of assignees) {
    const hasDept = Boolean(a.departmentId);
    const hasMember = Boolean(a.memberId);
    if (hasDept === hasMember) {
      return { ok: false, reason: '배정은 부서 또는 개인 중 하나만 지정해야 합니다.' };
    }
  }
  return { ok: true };
}

/** 이수 확인 시각 표시 (로컬) */
export function formatAckedAt(iso: string, locale = 'ko-KR'): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale, {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}

export function trainingStatusLabel(status: TrainingCourseStatus): string {
  if (status === 'published') return '게시';
  if (status === 'closed') return '종료';
  return '임시저장';
}

export type TrainingAttendanceStatus = 'PRESENT' | 'ABSENT' | 'EXCUSED';

export type TrainingSessionFilter = {
  fromIso?: string | null;
  toIso?: string | null;
  query?: string | null;
  instructorMemberId?: string | null;
};

export function validateTrainingSessionDraft(input: {
  title: string;
  heldAt: string;
}): { ok: boolean; reason?: string } {
  if (!input.title.trim()) return { ok: false, reason: '교육 주제를 입력해 주세요.' };
  const held = new Date(input.heldAt);
  if (Number.isNaN(held.getTime())) {
    return { ok: false, reason: '실시 일시를 확인해 주세요.' };
  }
  return { ok: true };
}

export function filterTrainingSessions<T extends {
  title: string;
  held_at: string;
  instructor_member_id: string | null;
  instructor_name: string | null;
  location: string | null;
}>(sessions: T[], filter: TrainingSessionFilter): T[] {
  const q = filter.query?.trim().toLowerCase() ?? '';
  const fromMs = filter.fromIso ? new Date(filter.fromIso).getTime() : null;
  const toMs = filter.toIso ? new Date(filter.toIso).getTime() : null;
  const instructorId = filter.instructorMemberId?.trim() || null;

  return sessions.filter((row) => {
    const heldMs = new Date(row.held_at).getTime();
    if (Number.isNaN(heldMs)) return false;
    if (fromMs != null && !Number.isNaN(fromMs) && heldMs < fromMs) return false;
    if (toMs != null && !Number.isNaN(toMs) && heldMs > toMs) return false;
    if (instructorId && row.instructor_member_id !== instructorId) return false;
    if (!q) return true;
    const hay = `${row.title} ${row.instructor_name ?? ''} ${row.location ?? ''}`.toLowerCase();
    return hay.includes(q);
  });
}

export function attendanceStatusLabel(status: TrainingAttendanceStatus): string {
  if (status === 'ABSENT') return '결석';
  if (status === 'EXCUSED') return '공결';
  return '출석';
}

export type TrainingSessionStatus =
  | 'DRAFT'
  | 'REVIEW_PENDING'
  | 'APPROVAL_PENDING'
  | 'APPROVED';

export function trainingSessionStatusLabel(status: TrainingSessionStatus): string {
  if (status === 'REVIEW_PENDING') return '검토 중';
  if (status === 'APPROVAL_PENDING') return '승인 대기';
  if (status === 'APPROVED') return '확정';
  return '초안';
}

/** 제출 시 다음 상태: 미선택→APPROVED, 검토만/둘다→REVIEW, 승인만→APPROVAL */
export function nextStatusAfterSubmit(input: {
  reviewerMemberId: string | null | undefined;
  approverMemberId: string | null | undefined;
}): { ok: true; status: TrainingSessionStatus } | { ok: false; reason: string } {
  const reviewer = input.reviewerMemberId?.trim() || null;
  const approver = input.approverMemberId?.trim() || null;
  if (reviewer && approver && reviewer === approver) {
    return { ok: false, reason: '검토자와 승인자는 서로 다른 사람이어야 합니다.' };
  }
  if (reviewer) return { ok: true, status: 'REVIEW_PENDING' };
  if (approver) return { ok: true, status: 'APPROVAL_PENDING' };
  return { ok: true, status: 'APPROVED' };
}

export function canDecideTrainingSession(input: {
  status: TrainingSessionStatus;
  actorMemberId: string;
  reviewerMemberId: string | null | undefined;
  approverMemberId: string | null | undefined;
  canManage: boolean;
}): boolean {
  if (input.canManage) {
    return input.status === 'REVIEW_PENDING' || input.status === 'APPROVAL_PENDING';
  }
  if (input.status === 'REVIEW_PENDING') {
    return input.reviewerMemberId === input.actorMemberId;
  }
  if (input.status === 'APPROVAL_PENDING') {
    return input.approverMemberId === input.actorMemberId;
  }
  return false;
}
