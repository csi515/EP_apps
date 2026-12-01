import assert from 'node:assert/strict';
import {
  attendanceConfirmMethodLabel,
  attendanceConfirmProgress,
  canAcknowledgeCourse,
  canAddSessionNominees,
  canConfirmSessionAttendance,
  canDecideTrainingSession,
  canReplaceSessionNominees,
  filterTrainingSessions,
  formatAckedAt,
  isAckCurrent,
  isAttendanceConfirmed,
  isMemberAssignedToCourse,
  needsReAck,
  nextStatusAfterSubmit,
  validateAssignees,
  validateTrainingAttachment,
  validateTrainingCourseDraft,
  validateTrainingSessionDraft,
} from './trainingAckEngine';

assert.equal(
  isMemberAssignedToCourse([{ memberId: 'm1' }], 'm1', []),
  true,
);
assert.equal(
  isMemberAssignedToCourse([{ departmentId: 'd1' }], 'm1', ['d1', 'd2']),
  true,
);
assert.equal(
  isMemberAssignedToCourse([{ departmentId: 'd9' }], 'm1', ['d1']),
  false,
);

assert.equal(isAckCurrent({ courseRevision: 2 }, 2), true);
assert.equal(isAckCurrent({ courseRevision: 1 }, 2), false);
assert.equal(needsReAck({ courseRevision: 1 }, 2), true);
assert.equal(needsReAck({ courseRevision: 2 }, 2), false);
assert.equal(needsReAck(null, 1), false);

assert.equal(
  canAcknowledgeCourse({
    status: 'published',
    assigned: true,
    ack: null,
    courseRevision: 1,
  }).ok,
  true,
);
assert.equal(
  canAcknowledgeCourse({
    status: 'published',
    assigned: true,
    ack: { courseRevision: 1 },
    courseRevision: 2,
  }).ok,
  true,
);
assert.equal(
  canAcknowledgeCourse({
    status: 'published',
    assigned: true,
    ack: { courseRevision: 2 },
    courseRevision: 2,
  }).ok,
  false,
);
assert.equal(
  canAcknowledgeCourse({
    status: 'draft',
    assigned: true,
    ack: null,
    courseRevision: 1,
  }).ok,
  false,
);

assert.equal(validateTrainingCourseDraft({ title: '', body: 'x' }).ok, false);
assert.equal(validateTrainingCourseDraft({ title: '안전교육', body: '내용' }).ok, true);

assert.equal(validateAssignees([]).ok, false);
assert.equal(validateAssignees([{ memberId: 'm1' }]).ok, true);
assert.equal(validateAssignees([{ departmentId: 'd1', memberId: 'm1' }]).ok, false);

const formatted = formatAckedAt('2026-03-15T10:30:45.000Z');
assert.equal(typeof formatted, 'string');
assert.ok(formatted.length > 8);

assert.equal(validateTrainingSessionDraft({ title: '', heldAt: '2026-03-15T10:00:00Z' }).ok, false);
assert.equal(
  validateTrainingSessionDraft({ title: '안전교육', heldAt: '2026-03-15T10:00:00Z' }).ok,
  true,
);

{
  const sessions = [
    {
      title: '화학물질 교육',
      held_at: '2026-03-10T09:00:00.000Z',
      instructor_member_id: 'm1',
      instructor_name: '김강사',
      location: '본관',
    },
    {
      title: '소방훈련',
      held_at: '2026-04-01T09:00:00.000Z',
      instructor_member_id: 'm2',
      instructor_name: '이강사',
      location: '운동장',
    },
  ];
  assert.equal(filterTrainingSessions(sessions, { query: '화학' }).length, 1);
  assert.equal(filterTrainingSessions(sessions, { instructorMemberId: 'm2' }).length, 1);
  assert.equal(
    filterTrainingSessions(sessions, {
      fromIso: '2026-03-15T00:00:00.000Z',
      toIso: '2026-04-30T00:00:00.000Z',
    }).length,
    1,
  );
}

{
  const instant = nextStatusAfterSubmit({ reviewerMemberId: null, approverMemberId: null });
  assert.equal(instant.ok, true);
  if (instant.ok) assert.equal(instant.status, 'APPROVED');

  const reviewOnly = nextStatusAfterSubmit({ reviewerMemberId: 'r1', approverMemberId: null });
  assert.equal(reviewOnly.ok, true);
  if (reviewOnly.ok) assert.equal(reviewOnly.status, 'REVIEW_PENDING');

  const approveOnly = nextStatusAfterSubmit({ reviewerMemberId: null, approverMemberId: 'a1' });
  assert.equal(approveOnly.ok, true);
  if (approveOnly.ok) assert.equal(approveOnly.status, 'APPROVAL_PENDING');

  assert.equal(nextStatusAfterSubmit({ reviewerMemberId: 'x', approverMemberId: 'x' }).ok, false);

  assert.equal(
    canDecideTrainingSession({
      status: 'REVIEW_PENDING',
      actorMemberId: 'r1',
      reviewerMemberId: 'r1',
      approverMemberId: 'a1',
      canManage: false,
    }),
    true,
  );
  assert.equal(
    canDecideTrainingSession({
      status: 'APPROVAL_PENDING',
      actorMemberId: 'r1',
      reviewerMemberId: 'r1',
      approverMemberId: 'a1',
      canManage: false,
    }),
    false,
  );
}

{
  assert.equal(
    canConfirmSessionAttendance({
      actorMemberId: 'm1',
      nominatedMemberId: 'm1',
      confirmedAt: null,
      sessionStatus: 'APPROVED',
    }),
    true,
  );
  assert.equal(
    canConfirmSessionAttendance({
      actorMemberId: 'm1',
      nominatedMemberId: 'm2',
      confirmedAt: null,
      sessionStatus: 'APPROVED',
    }),
    false,
  );
  assert.equal(
    canConfirmSessionAttendance({
      actorMemberId: 'm1',
      nominatedMemberId: 'm1',
      confirmedAt: '2026-12-01T00:00:00.000Z',
      sessionStatus: 'APPROVED',
    }),
    false,
  );
  assert.equal(isAttendanceConfirmed({ confirmed_at: null }), false);
  assert.equal(isAttendanceConfirmed({ confirmed_at: '2026-12-01T00:00:00.000Z' }), true);
  assert.deepEqual(
    attendanceConfirmProgress([
      { confirmed_at: null },
      { confirmed_at: 'x' },
      { confirmed_at: null },
    ]),
    { confirmed: 1, total: 3 },
  );

  assert.equal(canReplaceSessionNominees('DRAFT'), true);
  assert.equal(canReplaceSessionNominees('APPROVED'), false);
  assert.equal(canAddSessionNominees({ canManage: true, status: 'APPROVED' }), true);
  assert.equal(canAddSessionNominees({ canManage: true, status: 'DRAFT' }), false);
  assert.equal(canAddSessionNominees({ canManage: false, status: 'APPROVED' }), false);

  assert.equal(
    validateTrainingAttachment({
      kind: 'PHOTO',
      mimeType: 'image/jpeg',
      byteSize: 1000,
      existingPhotoCount: 0,
      existingMaterialCount: 0,
    }).ok,
    true,
  );
  assert.equal(
    validateTrainingAttachment({
      kind: 'PHOTO',
      mimeType: 'image/jpeg',
      byteSize: 1000,
      existingPhotoCount: 2,
      existingMaterialCount: 0,
    }).ok,
    false,
  );
  assert.equal(
    attendanceConfirmMethodLabel({
      member_id: 'm1',
      confirmed_at: 't',
      confirmed_by_member_id: 'm1',
      status: 'PRESENT',
    }),
    '본인 전자확인',
  );
  assert.equal(
    attendanceConfirmMethodLabel({
      member_id: 'm1',
      confirmed_at: 't',
      confirmed_by_member_id: 'admin',
      status: 'ABSENT',
    }),
    '관리자 처리',
  );
}

console.log('trainingAckEngine.test.ts: ok');
