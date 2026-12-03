import React from 'react';
import type { RolePermissionKey, RolePermissionMap } from '@/domain/permissions';
import { getPermissionCatalogGroupsForMatrix } from '@/domain/permissionCatalog';

type Props = {
  value: RolePermissionMap;
  onChange: (next: RolePermissionMap) => void;
  /** 활성 Capability(프리셋 − hidden). 전달 시 해당 사업장에 없는 권한 키 숨김 */
  activeCapabilityIds?: readonly string[] | null;
};

export function RolePermissionMatrix({ value, onChange, activeCapabilityIds }: Props) {
  const groups = getPermissionCatalogGroupsForMatrix(activeCapabilityIds);

  function handleToggle(key: RolePermissionKey, checked: boolean) {
    const next = { ...value, [key]: checked };
    if (key === 'members:manage') {
      next.members_manage = checked;
    } else if (key === 'members_manage') {
      next['members:manage'] = checked;
    } else if (key === 'resources_manage') {
      next['resources:manage'] = checked;
    } else if (key === 'resources:manage') {
      next.resources_manage = checked;
    } else if (key === 'grievances_manage') {
      next['feedbacks:read_all'] = checked;
    } else if (key === 'feedbacks:read_all') {
      next.grievances_manage = checked;
    }
    onChange(next);
  }

  return (
    <div className="space-y-4" data-testid="role-permission-matrix">
      {groups.map((group) => (
        <fieldset key={group.title} className="rounded-xl border border-slate-200 p-3">
          <legend className="px-1 text-sm font-bold text-slate-800">{group.title}</legend>
          <div className="mt-2 space-y-2">
            {group.items.map((item) => (
              <label
                key={item.key}
                className="flex min-h-11 items-start gap-3 text-sm"
                title={item.description}
              >
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 shrink-0"
                  checked={Boolean(value[item.key])}
                  onChange={(event) => handleToggle(item.key, event.target.checked)}
                />
                <span className="min-w-0">
                  <span className="block font-medium text-slate-800">{item.label}</span>
                  {item.description ? (
                    <span className="mt-0.5 block text-[11px] leading-snug text-slate-500">
                      {item.description}
                    </span>
                  ) : null}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
