import React, { useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import type { OrgNode } from './useOrganizationTree';
import { ORG_CHART_COPY } from './orgChartCopy';

type Props = {
  selectedCount: number;
  nodes: OrgNode[];
  /** 현재 보드 부서 — 미배치 전환 시 필요 */
  currentDepartmentId?: string | null;
  onClear: () => void;
  onMove: (departmentId: string) => void | Promise<void>;
  onUnassign?: () => void | Promise<void>;
};

export function OrgBulkMoveBar({
  selectedCount,
  nodes,
  currentDepartmentId = null,
  onClear,
  onMove,
  onUnassign,
}: Props) {
  const [targetId, setTargetId] = useState('');
  const [busy, setBusy] = useState(false);
  if (selectedCount <= 0) return null;

  const run = (action: () => void | Promise<void>) => {
    setBusy(true);
    void Promise.resolve(action()).finally(() => setBusy(false));
  };

  return (
    <div
      className="shrink-0 border-b border-indigo-100 bg-indigo-50/80 px-3 py-2.5"
      data-testid="org-bulk-move-bar"
      role="region"
      aria-label={ORG_CHART_COPY.selectedCount(selectedCount)}
    >
      <p className="mb-2 text-[11px] font-medium leading-snug text-indigo-900/80">
        {ORG_CHART_COPY.bulkSelectionHint}
      </p>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="shrink-0 rounded-lg bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800 ring-1 ring-slate-200">
          {ORG_CHART_COPY.selectedCount(selectedCount)}
        </span>
        <Select
          selectSize="sm"
          fullWidth={false}
          wrapperClassName="min-w-0 max-w-full flex-1 basis-[12rem]"
          value={targetId}
          onChange={(e) => setTargetId(e.target.value)}
          aria-label={ORG_CHART_COPY.bulkMovePick}
          disabled={busy}
        >
          <option value="">{ORG_CHART_COPY.bulkMovePick}</option>
          {[...nodes]
            .filter((n) => n.id !== currentDepartmentId)
            .sort((a, b) => a.path.localeCompare(b.path))
            .map((n) => (
              <option key={n.id} value={n.id}>
                {n.unitKind ? `${n.unitKind} · ` : ''}
                {n.name}
              </option>
            ))}
        </Select>
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={!targetId || busy}
          isLoading={busy}
          onClick={() => {
            if (!targetId) return;
            run(() => onMove(targetId));
          }}
        >
          {ORG_CHART_COPY.bulkMove}
        </Button>
        {onUnassign ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => run(() => onUnassign())}
          >
            {ORG_CHART_COPY.bulkUnassign}
          </Button>
        ) : null}
        <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClear}>
          {ORG_CHART_COPY.clearSelection}
        </Button>
      </div>
    </div>
  );
}
