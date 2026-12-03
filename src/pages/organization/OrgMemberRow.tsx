import React, { useMemo } from 'react';
import type { DepartmentScopeType } from '@/core/organizations/departmentScope';
import type { DynamicMemberRow, DynamicRoleRow } from '@/core/organizations/services/dynamicRoleService';
import { memberDisplayLabel } from '@/core/organizations/orgChartPrimitives';
import type { DepartmentMemberRow } from './useOrganizationTree';
import { ORG_CHART_COPY } from './orgChartCopy';
import { MEMBER_DRAG_MIME } from './orgMemberDrag';
import { FORM_CONTROL_CLASS } from '@/shared/components/ui/FormField';

function initials(member: DynamicMemberRow): string {
  return memberDisplayLabel(member).slice(0, 2).toUpperCase();
}

type Props = {
  member: DynamicMemberRow;
  placement: DepartmentMemberRow;
  roles: DynamicRoleRow[];
  /** ACL 직급 select에 쓸 옵션(호출자가 위임 가능 범위로 필터) */
  assignableRoles: DynamicRoleRow[];
  selected: boolean;
  canEditPlacement: boolean;
  canAssignRoles: boolean;
  onToggleSelect: (memberId: string) => void;
  onScopeChange: (scope: DepartmentScopeType) => void;
  onOrgRoleChange: (roleId: string | null) => void;
};

export function OrgMemberRow({
  member,
  placement,
  roles,
  assignableRoles,
  selected,
  canEditPlacement,
  canAssignRoles,
  onToggleSelect,
  onScopeChange,
  onOrgRoleChange,
}: Props) {
  const inactive = member.is_active === false;
  const orgRoleId = member.organization_role_id ?? '';
  const orgRoleName = useMemo(() => {
    if (!orgRoleId) return null;
    return roles.find((r) => r.id === orgRoleId)?.name ?? null;
  }, [orgRoleId, roles]);

  const roleOptions = useMemo(() => {
    const byId = new Map(assignableRoles.map((r) => [r.id, r]));
    if (orgRoleId && !byId.has(orgRoleId)) {
      const current = roles.find((r) => r.id === orgRoleId);
      if (current) byId.set(current.id, current);
    }
    return [...byId.values()].sort((a, b) => {
      const ao = a.rank_order ?? Number.MAX_SAFE_INTEGER;
      const bo = b.rank_order ?? Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;
      return a.name.localeCompare(b.name, 'ko');
    });
  }, [assignableRoles, orgRoleId, roles]);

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
      <input
        type="checkbox"
        className="h-4 w-4 shrink-0"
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
        {canEditPlacement ? (
          <select
            className={`${FORM_CONTROL_CLASS} h-9 w-[7rem] max-w-full shrink-0 py-0 text-xs`}
            value={placement.scope_type}
            onChange={(e) => onScopeChange(e.target.value as DepartmentScopeType)}
            aria-label={ORG_CHART_COPY.scope}
          >
            <option value="SELF_ONLY">{ORG_CHART_COPY.scopeMember}</option>
            <option value="DESCENDANTS">{ORG_CHART_COPY.scopeLeader}</option>
            <option value="GLOBAL">{ORG_CHART_COPY.scopeGlobal}</option>
          </select>
        ) : (
          <span className="shrink-0 text-[11px] font-medium text-slate-500">
            {placement.scope_type === 'DESCENDANTS'
              ? ORG_CHART_COPY.scopeLeader
              : placement.scope_type === 'GLOBAL'
                ? ORG_CHART_COPY.scopeGlobal
                : ORG_CHART_COPY.scopeMember}
          </span>
        )}
        {canAssignRoles ? (
          <select
            className={`${FORM_CONTROL_CLASS} h-9 w-[7.5rem] max-w-full shrink-0 py-0 text-xs`}
            value={orgRoleId}
            onChange={(e) => onOrgRoleChange(e.target.value || null)}
            aria-label={ORG_CHART_COPY.roleLabel}
            data-testid="org-member-acl-role"
          >
            <option value="">{ORG_CHART_COPY.roleNone}</option>
            {roleOptions.map((r) => (
              <option key={r.id} value={r.id} disabled={r.id === orgRoleId && !assignableRoles.some((a) => a.id === r.id)}>
                {r.name}
                {r.id === orgRoleId && !assignableRoles.some((a) => a.id === r.id)
                  ? ' (부여 권한 없음)'
                  : ''}
              </option>
            ))}
          </select>
        ) : (
          <span className="shrink-0 text-[11px] font-medium text-slate-600">
            {orgRoleName ?? ORG_CHART_COPY.roleNone}
          </span>
        )}
      </div>
    </li>
  );
}
