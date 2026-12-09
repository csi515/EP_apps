import React, { useState } from 'react';
import { Input } from '@/shared/components/ui/Input';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import type { SavedApprovalLine } from '../services/approvalWorkflowService';

type Props = {
  lines: SavedApprovalLine[];
  selectedId: string;
  busy?: boolean;
  canSave: boolean;
  onSelect: (lineId: string) => void;
  onSave: (title: string) => Promise<void> | void;
  onDelete?: (lineId: string) => Promise<void> | void;
};

export const ApprovalLinePicker: React.FC<Props> = ({
  lines,
  selectedId,
  busy = false,
  canSave,
  onSelect,
  onSave,
  onDelete,
}) => {
  const [saveOpen, setSaveOpen] = useState(false);
  const [lineTitle, setLineTitle] = useState('');
  const [saving, setSaving] = useState(false);

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-700">저장된 결재선</p>
        <Button
          type="button"
          disabled={busy || !canSave}
          onClick={() => {
            setLineTitle('');
            setSaveOpen(true);
          }}
          variant="outline" tone="brand" size="sm"
        >
          현재 결재선 저장
        </Button>
      </div>
      <Select
        aria-label="저장된 결재선"
        value={selectedId}
        onChange={(e) => onSelect(e.target.value)}
        disabled={busy}
      >
        <option value="">직접 선택</option>
        {lines.map((line) => (
          <option key={line.id} value={line.id}>
            {line.title} ({line.reviewer.name} → {line.approver.name})
          </option>
        ))}
      </Select>
      {selectedId && onDelete ? (
        <Button
          type="button"
          disabled={busy}
          onClick={() => void onDelete(selectedId)}
          variant="link" tone="danger" size="inline" className="h-9 text-xs"
        >
          선택한 결재선 삭제
        </Button>
      ) : null}

      {saveOpen ? (
        <div className="space-y-2 rounded-lg border border-indigo-100 bg-white p-3">
          <label className="block text-xs font-semibold text-slate-700">
            결재선 이름
            <Input
              value={lineTitle}
              onChange={(e) => setLineTitle(e.target.value)}
              inputSize="md" className="mt-1"
              placeholder="예: 구매 기본 결재선"
              maxLength={80}
            />
          </label>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline" size="sm" className="flex-1"
              onClick={() => setSaveOpen(false)}
              disabled={saving}
            >
              취소
            </Button>
            <Button
              type="button"
              variant="primary" size="sm" className="flex-1"
              disabled={saving || !lineTitle.trim()}
              onClick={() => {
                setSaving(true);
                void Promise.resolve(onSave(lineTitle.trim()))
                  .then(() => setSaveOpen(false))
                  .finally(() => setSaving(false));
              }}
            >
              저장
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
};
