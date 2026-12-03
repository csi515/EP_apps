import React, { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslate } from '@refinedev/core';
import { isOmnipotentOrgRole } from '@/core/auth/permissionsRole';
import { mergeManagePermissionFlags } from '@/domain/permissions';
import {
  canAccessCompanyApp,
  describeAppPermissionEffectiveState,
  listVisibleCompanyAppDutyAssignmentOptions,
  type CompanyAppAccessInput,
} from '@/pages/workspace/companyAppAccess';
import { listLauncherPublishedApps } from '@/pages/workspace/publishedCompanyApps';

type Props = {
  accessInput: CompanyAppAccessInput | null;
  canManage: boolean;
  /** @deprecated 사이드바 /assign 으로 대체 */
  onSwitchToAdmin?: () => void;
};

function appCardTone(available: boolean, omnipotent: boolean): string {
  if (omnipotent) return 'border-indigo-200 bg-indigo-50 text-indigo-900';
  if (available) return 'border-emerald-200 bg-emerald-50 text-emerald-900';
  return 'border-slate-100 bg-white text-slate-500';
}

export function StaffAccessMyLauncherView({
  accessInput,
}: Props): React.JSX.Element {
  const translate = useTranslate();
  const apps = useMemo(
    () => listLauncherPublishedApps().filter((app) => app.id !== 'org_admin'),
    [],
  );
  const duties = useMemo(() => listVisibleCompanyAppDutyAssignmentOptions(), []);
  const omnipotent = isOmnipotentOrgRole(accessInput?.role);

  const mergedFlags = useMemo(
    () =>
      mergeManagePermissionFlags({
        permissions: accessInput?.permissions,
        customRolePermissions: accessInput?.customRole?.permissions,
        feature_permissions: accessInput?.feature_permissions,
      }),
    [accessInput]
  );

  return (
    <div className="space-y-6" data-testid="staff-access-my-view">
      <div className="grid gap-2 grid-cols-2 lg:grid-cols-3">
        {apps.map((app) => {
          const openToAll = Boolean(app.openToAllMembers);
          const available = canAccessCompanyApp(app.id, accessInput);
          const state = describeAppPermissionEffectiveState(app.id, accessInput);
          const statusLabel = openToAll
            ? translate('ep.staffAccess.my.openToAll')
            : omnipotent
              ? translate('ep.staffAccess.my.dutyOmnipotent')
              : available
                ? translate('ep.staffAccess.state.available')
                : translate('ep.staffAccess.state.unavailable');
          return (
            <div
              key={app.id}
              className={`rounded-2xl border p-3.5 ${appCardTone(available || openToAll, omnipotent && !openToAll)}`}
              data-testid={`staff-access-my-app-${app.id}`}
              data-access-state={openToAll ? 'open_to_all' : state}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{app.label}</p>
                  <p className="mt-1 text-[11px] font-semibold">{statusLabel}</p>
                </div>
                {available ? (
                  <Link
                    to={app.path}
                    className="inline-flex shrink-0 items-center justify-center min-h-[36px] h-9 px-3 text-xs font-semibold gap-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                  >
                    {translate('ep.staffAccess.my.openApp')}
                  </Link>
                ) : null}
              </div>
            </div>
          );
        })}
      </div>

      <div data-testid="staff-access-my-duties">
        <p className="text-xs font-bold text-slate-800">
          {translate('ep.staffAccess.my.dutiesTitle')}
        </p>
        {omnipotent ? (
          <p className="mt-1 text-[11px] font-semibold text-indigo-700">
            {translate('ep.staffAccess.my.dutyOmnipotent')}
          </p>
        ) : null}
        <ul className="mt-2 space-y-1.5">
          {duties.map((opt) => {
            const held = omnipotent || mergedFlags[opt.key] === true;
            return (
              <li
                key={opt.key}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                  held
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-slate-100 bg-white text-slate-500'
                }`}
                data-testid={`staff-access-my-duty-${opt.key}`}
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">
                    {translate(opt.labelKey, opt.label)}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] opacity-80">
                    {translate(opt.descKey, opt.desc)}
                  </span>
                </span>
                <span className="shrink-0 text-[11px] font-bold">
                  {held
                    ? translate('ep.staffAccess.my.dutyHeld')
                    : translate('ep.staffAccess.my.dutyNone')}
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] leading-snug text-slate-600">
        {translate('ep.staffAccess.my.hint')}
      </p>
    </div>
  );
}
