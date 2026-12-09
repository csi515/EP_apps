import React from 'react';
import type { AlignmentContext, AlignmentSlot } from '../domain/mboOrgAlignedTreeEngine';
import { MBO_COPY } from './mboUiCopy';
import { SelectableCard } from '@/shared/components/ui/SelectableCard';

type Props = {
  context: AlignmentContext;
  onSelectSlot?: (slot: AlignmentSlot) => void;
  onEmptyScopeAction?: () => void;
  /** 내 KPI 슬롯이 비어 있을 때 (등록/조회 CTA) */
  onEmptyMineAction?: () => void;
  emptyMineHint?: string;
};

function Slot({
  slot,
  label,
  count = 0,
  emptyHint,
  onSelect,
  onEmptyAction,
}: {
  slot: AlignmentSlot;
  label: string;
  count?: number;
  emptyHint?: string;
  onSelect?: (slot: AlignmentSlot) => void;
  onEmptyAction?: () => void;
}) {
  const hasItems = count > 0;
  const enabled = hasItems || Boolean(onEmptyAction);
  const countLabel = MBO_COPY.alignmentSlotCount(count);
  return (
    <SelectableCard
      type="button"
      disabled={!enabled}
      onClick={() => {
        if (hasItems) onSelect?.(slot);
        else onEmptyAction?.();
      }}
      title={!hasItems && emptyHint ? emptyHint : undefined}
      appearance="flush" fullWidth={false} className="flex min-h-9 min-w-0 flex-1 items-center justify-between gap-2 border-b border-slate-200 px-2 py-1.5 last:border-b-0 sm:border-b-0 sm:border-r sm:last:border-r-0"
      data-testid={`mbo-align-slot-${slot}`}
      aria-label={
        hasItems
          ? `${label}: ${countLabel}`
          : onEmptyAction
            ? `${label}: ${MBO_COPY.emptyGoalsSeeUpstream}`
            : `${label}: ${MBO_COPY.alignmentEmpty}`
      }
    >
      <p className="truncate text-[11px] font-medium text-slate-500">{label}</p>
      <p
        className={[
          'shrink-0 tabular-nums text-[11px] font-semibold',
          hasItems ? 'text-slate-800' : 'text-slate-400',
        ].join(' ')}
      >
        {countLabel}
      </p>
    </SelectableCard>
  );
}

export const MboAlignmentContextStrip: React.FC<Props> = ({
  context,
  onSelectSlot,
  onEmptyScopeAction,
  onEmptyMineAction,
  emptyMineHint,
}) => {
  return (
    <section
      className="border border-slate-200 bg-white"
      data-testid="mbo-alignment-strip"
      aria-label={MBO_COPY.alignmentGoalsSummary}
    >
      <div className="flex flex-col sm:flex-row">
        <Slot
          slot="company"
          label={MBO_COPY.alignmentCompany}
          count={context.companyCount}
          emptyHint={
            context.departmentCount > 0
              ? MBO_COPY.parentGoalUnlinked
              : MBO_COPY.alignmentEmptyHint
          }
          onSelect={onSelectSlot}
          onEmptyAction={!context.company ? onEmptyScopeAction : undefined}
        />
        <Slot
          slot="department"
          label={MBO_COPY.alignmentDept}
          count={context.departmentCount}
          emptyHint={MBO_COPY.alignmentEmptyHint}
          onSelect={onSelectSlot}
          onEmptyAction={!context.department ? onEmptyScopeAction : undefined}
        />
        <Slot
          slot="mine"
          label={MBO_COPY.alignmentMine}
          count={context.mineCount}
          emptyHint={emptyMineHint ?? MBO_COPY.alignmentEmptyMineHint}
          onSelect={onSelectSlot}
          onEmptyAction={!context.mine ? onEmptyMineAction : undefined}
        />
      </div>
    </section>
  );
};
