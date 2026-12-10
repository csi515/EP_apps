import assert from 'node:assert/strict';
import { DEFAULT_MBO_CYCLE } from './mboCycle';
import {
  canEditExecutionProject,
  canEditMboGoalFields,
  computeMboLockRatioLabel,
  countPendingGoalApprovals,
  isCycleGoalsLocked,
  resolveMboGoalLockView,
} from './mboTwoTierLockEngine';

assert.equal(isCycleGoalsLocked(DEFAULT_MBO_CYCLE, new Date(2026, 0, 31)), false);
assert.equal(isCycleGoalsLocked(DEFAULT_MBO_CYCLE, new Date(2026, 1, 1)), true);
assert.equal(canEditExecutionProject(), true);
assert.equal(canEditMboGoalFields('approved', true), false);
// D3·D8: 잠금 중에는 작성 중·반려 목표도 직접 수정 불가 (우회 옵션 없음)
assert.equal(canEditMboGoalFields('draft', true), false);
assert.equal(canEditMboGoalFields('rejected', true), false);
assert.equal(canEditMboGoalFields('draft', false), true);

// D8: 관리자·팀장 우회 없음 — 잠금 중 확정 목표는 누구에게나 strict lock
const lockedApproved = resolveMboGoalLockView('approved', true);
assert.equal(lockedApproved.isStrictLocked, true);
assert.equal(lockedApproved.lockStatus, 'LOCKED');
assert.equal('managerOverrideActive' in lockedApproved, false);
assert.equal(resolveMboGoalLockView('draft', true).isStrictLocked, true);
assert.equal(resolveMboGoalLockView('approved', false).isStrictLocked, false);

const pending = resolveMboGoalLockView('submitted', false);
assert.equal(pending.lockStatus, 'PENDING_APPROVAL');
const changeReq = resolveMboGoalLockView('submitted', true);
assert.equal(changeReq.lockStatus, 'CHANGE_REQUESTED');

assert.equal(countPendingGoalApprovals([{ status: 'submitted', ownerId: 'u1' }]), 1);

const ratio = computeMboLockRatioLabel(
  [
    { status: 'approved', ownerId: 'u1' },
    { status: 'draft', ownerId: 'u2' },
  ],
  ['u1', 'u2'],
  true,
);
assert.equal(ratio.lockedCount, 1);

console.log('mboTwoTierLockEngine.test.ts OK');
