import assert from 'node:assert/strict';
import {
  DEFAULT_MBO_CYCLE,
  areGoalsLocked,
  calendarDate,
  isReviewWindowOpen,
  normalizeCycleSettings,
  withGoalsForceLocked,
  withGoalsUnlocked,
} from './mboCycle';

assert.equal(areGoalsLocked(DEFAULT_MBO_CYCLE, new Date(2026, 0, 31)), false);
assert.equal(areGoalsLocked(DEFAULT_MBO_CYCLE, new Date(2026, 1, 1)), true);
assert.equal(areGoalsLocked({ ...DEFAULT_MBO_CYCLE, goalLockEnabled: false }, new Date(2026, 5, 1)), false);

{
  const now = new Date(2026, 10, 24);
  const forced = withGoalsForceLocked(DEFAULT_MBO_CYCLE, now);
  assert.equal(areGoalsLocked(forced, now), true);
  assert.equal(areGoalsLocked(withGoalsUnlocked(forced), now), false);
}

// G6: 1월 1일에 "목표 잠금"을 누르면 즉시 잠긴다 (전년도 12/31 저장 버그 회귀)
{
  const jan1 = new Date(2027, 0, 1);
  assert.equal(areGoalsLocked(DEFAULT_MBO_CYCLE, jan1), false, '기본값: 1월은 목표 설정 기간');
  const forced = withGoalsForceLocked(DEFAULT_MBO_CYCLE, jan1);
  assert.equal(forced.goalLockForcedYear, 2027);
  assert.equal(forced.goalLockMonth, DEFAULT_MBO_CYCLE.goalLockMonth, '잠금일 설정은 바꾸지 않음');
  assert.equal(forced.goalLockDay, DEFAULT_MBO_CYCLE.goalLockDay);
  assert.equal(areGoalsLocked(forced, jan1), true);
  assert.equal(areGoalsLocked(forced, new Date(2027, 0, 15)), true, '같은 해 1월 내내 잠금 유지');
  assert.equal(areGoalsLocked(forced, new Date(2027, 11, 31)), true);
  // 다음 해 1월에는 잠금일 규칙으로 돌아가 목표 설정 기간이 열린다
  assert.equal(areGoalsLocked(forced, new Date(2028, 0, 10)), false);
  assert.equal(areGoalsLocked(forced, new Date(2028, 1, 1)), true);
  const unlocked = withGoalsUnlocked(forced);
  assert.equal(unlocked.goalLockForcedYear, null);
  assert.equal(areGoalsLocked(unlocked, jan1), false);
}

// 즉시 잠금은 어떤 날짜에 눌러도 그날 바로 적용
for (const day of [new Date(2026, 0, 1), new Date(2026, 0, 31), new Date(2026, 5, 15), new Date(2026, 11, 31)]) {
  assert.equal(areGoalsLocked(withGoalsForceLocked(DEFAULT_MBO_CYCLE, day), day), true, day.toDateString());
}

// 잠금 꺼짐이 즉시 잠금 연도보다 우선 (해제)
assert.equal(
  areGoalsLocked({ ...DEFAULT_MBO_CYCLE, goalLockEnabled: false, goalLockForcedYear: 2026 }, new Date(2026, 3, 1)),
  false,
);

// 월말 보정: 2/31 → 2/28
assert.equal(areGoalsLocked({ ...DEFAULT_MBO_CYCLE, goalLockMonth: 2, goalLockDay: 31 }, new Date(2026, 1, 28)), false);
assert.equal(areGoalsLocked({ ...DEFAULT_MBO_CYCLE, goalLockMonth: 2, goalLockDay: 31 }, new Date(2026, 2, 1)), true);

assert.equal(isReviewWindowOpen(DEFAULT_MBO_CYCLE, new Date(2026, 10, 30)), false);
assert.equal(isReviewWindowOpen(DEFAULT_MBO_CYCLE, new Date(2026, 11, 1)), true);
assert.equal(isReviewWindowOpen(DEFAULT_MBO_CYCLE, new Date(2026, 11, 31)), true);
assert.equal(isReviewWindowOpen(DEFAULT_MBO_CYCLE, new Date(2027, 0, 1)), false);

const feb = calendarDate(2026, 2, 31);
assert.equal(feb.getMonth(), 1);
assert.equal(feb.getDate(), 28);

const normalized = normalizeCycleSettings(null);
assert.equal(normalized.goalLockMonth, 1);
assert.equal(normalized.reviewStartMonth, 12);
assert.equal(normalized.goalLockForcedYear, null);
assert.equal(normalizeCycleSettings({ goalLockForcedYear: 2026 }).goalLockForcedYear, 2026);

console.log('mboCycle.test.ts: ok');
