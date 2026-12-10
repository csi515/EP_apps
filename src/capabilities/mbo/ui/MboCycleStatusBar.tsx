import React, { useEffect } from 'react';
import { CalendarClock, ChevronDown } from 'lucide-react';
import {
  areGoalsLocked,
  DEFAULT_MBO_CYCLE,
  isReviewWindowOpen,
  type MboCycleSettings,
} from '../domain/mboCycle';
import { formatLockLabel, formatReviewLabel } from '../domain/mboCycleDisplay';
import { getMboCycleSettings } from '../services/mboCycleService';
import { MBO_COPY } from './mboUiCopy';

type Props = {
  organizationId: string | null;
  settings: MboCycleSettings;
  onSettingsChange: (settings: MboCycleSettings) => void;
  /** 서버 판정(core.mbo_goals_locked_now). 없으면 같은 규칙의 클라이언트 사본으로 계산 */
  locked?: boolean;
};

/** 사이클 상태 요약 — 안내 본문은 기본 접힘 */
export function MboCycleStatusBar({
  organizationId,
  settings,
  onSettingsChange,
  locked: lockedProp,
}: Props) {
  const now = new Date();
  const locked = lockedProp ?? areGoalsLocked(settings, now);
  const reviewOpen = isReviewWindowOpen(settings, now);
  const reviewLabel = formatReviewLabel(settings);

  useEffect(() => {
    if (!organizationId) {
      onSettingsChange(DEFAULT_MBO_CYCLE);
      return;
    }
    void getMboCycleSettings(organizationId)
      .then((next) => {
        onSettingsChange(next);
      })
      .catch(() => {
        onSettingsChange(DEFAULT_MBO_CYCLE);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [organizationId]);

  const lockSummary = locked ? MBO_COPY.lockActive : MBO_COPY.lockOff;

  return (
    <div
      className="border border-slate-200 bg-white"
      data-testid="mbo-cycle-status-bar"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 px-2.5 py-1 text-[11px] font-semibold text-slate-700">
        <CalendarClock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden />
        <span data-testid="mbo-cycle-lock-label">{formatLockLabel(settings, now)}</span>
        <span className={locked ? 'text-amber-800' : 'text-slate-600'}>{lockSummary}</span>
        <span className="font-medium text-slate-500" data-testid="mbo-cycle-review-label">
          {reviewLabel}
        </span>
        {reviewOpen ? <span className="text-slate-600">{MBO_COPY.cycleReviewOpen}</span> : null}
      </div>

      <details className="group border-t border-slate-200">
        <summary className="flex min-h-9 cursor-pointer list-none items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-slate-600 marker:content-none">
          <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" aria-hidden />
          {MBO_COPY.cyclePolicyDetails}
        </summary>
        <div className="space-y-0.5 px-2.5 pb-2 text-[11px] leading-snug text-slate-600">
          <p>{MBO_COPY.cyclePolicyCompact(reviewLabel)}</p>
          {locked ? <p>{MBO_COPY.cycleLockedNoDirectEdit}</p> : null}
        </div>
      </details>
    </div>
  );
}
