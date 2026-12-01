import assert from 'node:assert/strict';
import {
  canAcknowledgeCourse,
  canDecideTrainingSession,
  filterTrainingSessions,
  formatAckedAt,
  isAckCurrent,
  isMemberAssignedToCourse,
  needsReAck,
  nextStatusAfterSubmit,
  validateAssignees,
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

console.log('trainingAckEngine.test.ts: ok');
