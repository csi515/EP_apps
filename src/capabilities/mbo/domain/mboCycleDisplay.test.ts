import assert from 'node:assert/strict';
import { DEFAULT_MBO_CYCLE, type MboCycleSettings } from './mboCycle';
import { formatLockLabel, formatReviewLabel } from './mboCycleDisplay';

function run() {
  const unlocked: MboCycleSettings = { ...DEFAULT_MBO_CYCLE, goalLockEnabled: false };
  assert.equal(formatLockLabel(unlocked, new Date(2026, 5, 15)), '목표 잠금 해제됨');

  const beforeLock = new Date(2026, 0, 15); // 1/15 — 마감 전
  assert.equal(
    formatLockLabel(DEFAULT_MBO_CYCLE, beforeLock),
    '목표 수정 마감 1/31까지',
  );

  const onLockDay = new Date(2026, 0, 31); // 1/31 — 아직 수정 가능
  assert.equal(
    formatLockLabel(DEFAULT_MBO_CYCLE, onLockDay),
    '목표 수정 마감 1/31까지',
  );

  const afterLock = new Date(2026, 1, 1); // 2/1 — 잠금
  assert.equal(
    formatLockLabel(DEFAULT_MBO_CYCLE, afterLock),
    '목표 잠금 중 (1/31 이후)',
  );

  assert.equal(formatReviewLabel(DEFAULT_MBO_CYCLE), '평가 12/1 ~ 12/31');
  console.log('[test:mbo-cycle-display] ok');
}

run();
