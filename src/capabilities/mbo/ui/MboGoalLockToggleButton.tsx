import React, { useState } from 'react';
import { Lock, LockOpen } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { showToast } from '@/shared/feedback/uiFeedback';
import {
  areGoalsLocked,
  withGoalsForceLocked,
  withGoalsUnlocked,
  type MboCycleSettings,
} from '../domain/mboCycle';
import { upsertMboCycleSettings } from '../services/mboCycleService';
import { MBO_COPY } from './mboUiCopy';

type Props = {
  organizationId: string | null;
  settings: MboCycleSettings;
  onSettingsChange: (settings: MboCycleSettings) => void;
  canToggle: boolean;
  /** 서버 판정(core.mbo_goals_locked_now). 없으면 같은 규칙의 클라이언트 사본으로 계산 */
  locked?: boolean;
  size?: 'sm' | 'md' | 'lg';
};

/** 목표 잠금/해제 — PageHeader 등 CTA 옆에 배치 */
export function MboGoalLockToggleButton({
  organizationId,
  settings,
  onSettingsChange,
  canToggle,
  locked: lockedProp,
  size = 'lg',
}: Props) {
  const [toggleBusy, setToggleBusy] = useState(false);
  const locked = lockedProp ?? areGoalsLocked(settings, new Date());

  if (!canToggle || !organizationId) return null;

  const handleToggleLock = async () => {
    if (toggleBusy) return;
    setToggleBusy(true);
    try {
      // G6: 즉시 잠금은 누른 날짜와 관계없이(1월 1일 포함) 적용 — goal_lock_forced_year
      const next = locked
        ? withGoalsUnlocked(settings)
        : withGoalsForceLocked(settings, new Date());
      const saved = await upsertMboCycleSettings(organizationId, next);
      onSettingsChange(saved);
      showToast(
        locked ? MBO_COPY.goalLockToggleUnlockedToast : MBO_COPY.goalLockToggleLockedToast,
        'success',
      );
    } catch (cause) {
      showToast(
        cause instanceof Error ? cause.message : MBO_COPY.goalLockToggleFailed,
        'error',
      );
    } finally {
      setToggleBusy(false);
    }
  };

  return (
    <Button
      variant={locked ? 'secondary' : 'primary'}
      size={size}
      isLoading={toggleBusy}
      onClick={() => void handleToggleLock()}
      title={MBO_COPY.goalLockToggleHint}
      data-testid="mbo-goal-lock-toggle"
    >
      {locked ? (
        <LockOpen className="h-3.5 w-3.5" aria-hidden />
      ) : (
        <Lock className="h-3.5 w-3.5" aria-hidden />
      )}
      {locked ? MBO_COPY.goalLockToggleUnlock : MBO_COPY.goalLockToggleLock}
    </Button>
  );
}
