import React, { useEffect, useState } from 'react';
import { Modal } from '@/shared/components/ui/Modal';
import { showToast } from '@/shared/feedback/uiFeedback';
import { Button } from '@/shared/components/ui/Button';
import {
  DEFAULT_MBO_CYCLE,
  type MboCycleSettings,
} from '../domain/mboCycle';
import {
  applyReviewEnd,
  applyReviewStart,
  reviewEndToIso,
  reviewStartToIso,
} from '../domain/mboCycleDisplay';
import { upsertMboCycleSettings } from '../services/mboCycleService';
import { MBO_COPY } from './mboUiCopy';

type Props = {
  open: boolean;
  organizationId: string;
  canEdit: boolean;
  initialSettings: MboCycleSettings;
  onClose: () => void;
  onSaved: (settings: MboCycleSettings) => void;
};

export function MboCycleSettingsModal({
  open,
  organizationId,
  canEdit,
  initialSettings,
  onClose,
  onSaved,
}: Props) {
  const displayYear = new Date().getFullYear();
  const [settings, setSettings] = useState<MboCycleSettings>(initialSettings);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setSettings(initialSettings);
  }, [open, initialSettings]);

  const reviewStartIso = reviewStartToIso(displayYear, settings);
  const reviewEndIso = reviewEndToIso(displayYear, settings);

  async function save() {
    if (!canEdit) return;
    setBusy(true);
    try {
      // 목표 잠금 상태는 상태바 토글로만 바꾸므로, 여기서는 평가 기간만 반영한다.
      const next = await upsertMboCycleSettings(organizationId, {
        ...settings,
        goalLockEnabled: initialSettings.goalLockEnabled,
        goalLockMonth: initialSettings.goalLockMonth,
        goalLockDay: initialSettings.goalLockDay,
      });
      onSaved(next);
      showToast(MBO_COPY.cycleSettingsSaved, 'success');
      onClose();
    } catch (error) {
      showToast(error instanceof Error ? error.message : '저장 실패', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={MBO_COPY.cycleSettingsTitle}
      maxWidth="lg"
      intent="form"
      description={MBO_COPY.cycleSettingsDesc}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost" size="lg"
            onClick={onClose}
          >
            취소
          </Button>
          {canEdit ? (
            <Button
              type="button"
              disabled={busy}
              variant="solid" tone="neutral" size="lg"
              onClick={() => void save()}
            >
              저장
            </Button>
          ) : null}
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        <FieldBlock label="연말 평가 시작일" disabled={!canEdit}>
          <input
            type="date"
            disabled={!canEdit}
            className="min-h-12 w-full rounded-xl border border-slate-200 px-3"
            value={reviewStartIso}
            onChange={(e) => setSettings((c) => applyReviewStart(c, e.target.value))}
          />
        </FieldBlock>

        <FieldBlock label="연말 평가 종료일" disabled={!canEdit}>
          <input
            type="date"
            disabled={!canEdit}
            className="min-h-12 w-full rounded-xl border border-slate-200 px-3"
            value={reviewEndIso}
            onChange={(e) => setSettings((c) => applyReviewEnd(c, e.target.value))}
          />
        </FieldBlock>

        {canEdit ? (
          <Button
            type="button"
            variant="outline" size="lg" className="w-full"
            onClick={() =>
              setSettings((c) => ({
                ...c,
                reviewStartMonth: DEFAULT_MBO_CYCLE.reviewStartMonth,
                reviewStartDay: DEFAULT_MBO_CYCLE.reviewStartDay,
                reviewEndMonth: DEFAULT_MBO_CYCLE.reviewEndMonth,
                reviewEndDay: DEFAULT_MBO_CYCLE.reviewEndDay,
              }))
            }
          >
            {MBO_COPY.cycleSettingsDefault}
          </Button>
        ) : (
          <p className="text-xs text-slate-500">사업주·관리자만 변경할 수 있습니다.</p>
        )}

        <p className="text-xs leading-relaxed text-slate-500">
          분기·월별 진행 기록은 연중 작성할 수 있습니다. 평가 점수는 급여·승진과 연결되지 않습니다.
        </p>
      </div>
    </Modal>
  );
}

function FieldBlock({
  label,
  disabled,
  children,
}: {
  label: string;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className={`block text-xs font-bold text-slate-600 ${disabled ? 'opacity-50' : ''}`}>
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}
