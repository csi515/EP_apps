import React, { useMemo } from 'react';
import type { DynamicMemberRow } from '@/core/organizations/services/dynamicRoleService';
import { memberDisplayLabel } from '@/core/organizations/orgChartPrimitives';
import {
  listPositionOptionsForUnit,
  resolveDisplayPositionTitle,
  type OrgPositionMasterLike,
} from '@/core/organizations/orgUnitPositionEngine';
import type { DepartmentMemberRow } from './useOrganizationTree';
import { ORG_CHART_COPY } from './orgChartCopy';
import { MEMBER_DRAG_MIME } from './orgMemberDrag';
import { FORM_CONTROL_CLASS } from '@/shared/components/ui/FormField';
import { Select } from '@/shared/components/ui/Select';
import { Checkbox } from '@/shared/components/ui/Checkbox';

function initials(member: DynamicMemberRow): string {
  return memberDisplayLabel(member).slice(0, 2).toUpperCase();
}

type Props = {
  member: DynamicMemberRow;
  placement: DepartmentMemberRow;
  unitKind: string | null;
  /** 직책 마스터(없으면 엔진 시드 폴백) */
  positionMasters?: readonly OrgPositionMasterLike[] | null;
  selected: boolean;
  canEditPlacement: boolean;
  onToggleSelect: (memberId: string) => void;
  onPositionChange: (positionTitle: string) => void;
};

export function OrgMemberRow({
  member,
  placement,
  unitKind,
  positionMasters,
  selected,
  canEditPlacement,
  onToggleSelect,
  onPositionChange,
}: Props) {
  const inactive = member.is_active === false;

  const displayPosition = resolveDisplayPositionTitle({
    unitKind,
    scopeType: placement.scope_type,
    positionTitle: placement.position_title,
  });

  const positionOptions = useMemo(() => {
    const opts = listPositionOptionsForUnit(unitKind, positionMasters);
    if (displayPosition && !opts.includes(displayPosition)) {
      return [displayPosition, ...opts];
    }
    return opts;
  }, [unitKind, positionMasters, displayPosition]);

  const suggestedLeader = useMemo(
    () => listPositionOptionsForUnit(unitKind, positionMasters)[0] ?? '',
    [unitKind, positionMasters],
  );

  return (
    <li
      className={[
        'flex min-h-11 w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-slate-100 px-3 py-2',
        selected ? 'bg-indigo-50/70' : 'bg-white hover:bg-slate-50',
        inactive ? 'opacity-60' : '',
      ].join(' ')}
      draggable={canEditPlacement}
      onDragStart={(e) => {
        if (!canEditPlacement) return;
        e.dataTransfer.setData(MEMBER_DRAG_MIME, member.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
    >
      <Checkbox
        checked={selected}
        onChange={() => onToggleSelect(member.id)}
        aria-label={memberDisplayLabel(member)}
        disabled={!canEditPlacement}
 />
      <span
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-[10px] font-bold text-slate-700"
        aria-hidden
      >
        {initials(member)}
      </span>
      <div className="min-w-0 flex-1 basis-[8rem]">
        <p className="truncate text-sm font-semibold text-slate-900">{memberDisplayLabel(member)}</p>
        {inactive ? (
          <p className="text-[10px] font-semibold text-slate-500">비활성</p>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-wrap items-center gap-1.5 sm:ml-auto">
        <label className="sr-only" htmlFor={`org-pos-${placement.id}`}>
          {ORG_CHART_COPY.positionLabel}
        </label>
        {canEditPlacement ? (
          <Select
            id={`org-pos-${placement.id}`}
            wrapperClassName="w-[7.5rem] max-w-full shrink-0"
            value={displayPosition}
            title={ORG_CHART_COPY.positionHint}
            onChange={(e) => onPositionChange(e.target.value)}
            aria-label={ORG_CHART_COPY.positionLabel}
            data-testid="org-member-position"
          >
            {positionOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt === suggestedLeader ? `${opt} ★` : opt}
              </option>
            ))}
          </Select>
        ) : (
          <span className="shrink-0 text-[11px] font-medium text-slate-500">{displayPosition}</span>
        )}
      </div>
    </li>
  );
}
