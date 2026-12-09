import React, { useMemo, useState } from 'react';
import { UserRound } from 'lucide-react';
import { useTranslate } from '@refinedev/core';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { confirmAction, showToast } from '@/shared/feedback/uiFeedback';
import { grantMemberFeaturePermission } from '@/core/organizations/services/dynamicRoleService';
import type {
  DynamicMemberRow,
  DynamicRoleRow,
} from '@/core/organizations/services/dynamicRoleService';
import { StorageService } from '@/services/storage';
import {
  COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS,
  canAccessCompanyApp,
  describeAppPermissionEffectiveState,
  isFeaturePermissionGranted,
  listVisibleCompanyAppDutyAssignmentOptions,
  isCompanyAppUsageToggleEnabled,
  patchFeaturePermissionMap,
  type CompanyAppAccessInput,
} from '@/pages/workspace/companyAppAccess';
import { listAssignablePublishedApps } from '@/pages/workspace/publishedCompanyApps';
import {
  FeaturePermissionSection,
  FeaturePermissionToggleRow,
  memberDisplayName,
  memberInitial,
} from '@/pages/members/memberFeaturePermissionShared';

const MANAGER_OPTIONS = listVisibleCompanyAppDutyAssignmentOptions();

type SheetTab = 'apps' | 'duties' | 'final';

type Props = {
  member: DynamicMemberRow | null;
  roles?: readonly DynamicRoleRow[];
  selfUserId?: string | null;
  initialTab?: SheetTab;
  onClose: () => void;
  onError: (message: string) => void;
  onMemberUpdated: (member: DynamicMemberRow) => void;
};

export function StaffAccessMemberSheet({
  member,
  roles = [],
  selfUserId,
  initialTab = 'apps',
  onClose,
  onError,
  onMemberUpdated,
}: Props): React.JSX.Element {
  const translate = useTranslate();
  const [tab, setTab] = useState<SheetTab>(initialTab);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [inlineStatus, setInlineStatus] = useState<'idle' | 'saved' | 'error'>('idle');

  const accessInput: CompanyAppAccessInput | null = useMemo(() => {
    if (!member) return null;
    const roleRow = roles.find((r) => r.id === member.organization_role_id);
    return {
      role: member.role,
      customRole: roleRow ? { permissions: roleRow.permissions } : null,
      permissions: roleRow?.permissions ?? null,
      feature_permissions: member.feature_permissions ?? null,
    };
  }, [member, roles]);

  /** 상단 n/N 은 실효 접근(개별·직급·담당) 기준 */
  const appEnabledCount = useMemo(() => {
    if (!member || !accessInput) return 0;
    return COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.filter(
      (o) => o.appId && canAccessCompanyApp(o.appId, accessInput),
    ).length;
  }, [member, accessInput]);

  const managerEnabledCount = useMemo(() => {
    if (!member) return 0;
    return MANAGER_OPTIONS.filter((o) =>
      isFeaturePermissionGranted(member.feature_permissions, o.key)
    ).length;
  }, [member]);

  const isSelf = Boolean(member && selfUserId && member.user_id === selfUserId);

  function syncSelfActiveUser(nextPerms: Record<string, boolean>) {
    if (!isSelf) return;
    const active = StorageService.getActiveUser();
    if (!active?.id) return;
    StorageService.setActiveUser({
      ...active,
      feature_permissions: nextPerms,
    });
  }

  async function setPermission(key: string, enabled: boolean) {
    if (!member) return;
    if (isSelf && MANAGER_OPTIONS.some((o) => o.key === key)) {
      onError(translate('ep.permissions.selfDutyLocked'));
      return;
    }
    setSavingKey(key);
    setInlineStatus('idle');
    try {
      await grantMemberFeaturePermission(member.id, key, enabled);
      const nextPerms = patchFeaturePermissionMap(member.feature_permissions, key, enabled);
      const updated: DynamicMemberRow = {
        ...member,
        feature_permissions: nextPerms,
      };
      onMemberUpdated(updated);
      syncSelfActiveUser(nextPerms);
      setInlineStatus('saved');
    } catch (err) {
      setInlineStatus('error');
      onError(err instanceof Error ? err.message : translate('ep.permissions.saveError'));
    } finally {
      setSavingKey(null);
    }
  }

  async function applyAllAppUsage(enabled: boolean) {
    if (!member) return;
    if (isSelf && !enabled) {
      const ok = await confirmAction({
        title: translate('ep.permissions.selfClearAppsTitle'),
        message: translate('ep.permissions.selfClearAppsConfirm'),
        isDestructive: true,
      });
      if (!ok) return;
    }
    setBulkBusy(true);
    setInlineStatus('idle');
    try {
      let nextPerms = { ...(member.feature_permissions || {}) };
      for (const opt of COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS) {
        await grantMemberFeaturePermission(member.id, opt.key, enabled);
        nextPerms = patchFeaturePermissionMap(nextPerms, opt.key, enabled);
      }
      const updated = { ...member, feature_permissions: nextPerms };
      onMemberUpdated(updated);
      syncSelfActiveUser(nextPerms);
      setInlineStatus('saved');
      showToast(
        enabled
          ? translate('ep.permissions.bulkAllGranted')
          : translate('ep.permissions.bulkAllRevoked'),
        'success'
      );
    } catch (err) {
      setInlineStatus('error');
      onError(err instanceof Error ? err.message : translate('ep.permissions.saveError'));
    } finally {
      setBulkBusy(false);
    }
  }

  const busy = Boolean(savingKey) || bulkBusy;
  const assignableApps = listAssignablePublishedApps();

  return (
    <Modal
      isOpen={Boolean(member)}
      onClose={onClose}
      title={translate('ep.permissions.title')}
      description={translate('ep.permissions.description')}
      maxWidth="lg"
      intent="form"
      footer={
        <div className="flex items-center justify-between gap-3">
          <p
            className={`text-[11px] font-semibold ${
              inlineStatus === 'error'
                ? 'text-rose-600'
                : inlineStatus === 'saved'
                  ? 'text-emerald-600'
                  : 'text-transparent'
            }`}
            aria-live="polite"
          >
            {inlineStatus === 'saved'
              ? translate('ep.permissions.saved')
              : inlineStatus === 'error'
                ? translate('ep.permissions.saveError')
                : '—'}
          </p>
          <Button type="button" variant="primary" onClick={onClose}>
            {translate('ep.permissions.done')}
          </Button>
        </div>
      }
    >
      {member ? (
        <div className="space-y-4" data-testid="staff-access-member-sheet">
          <div className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-lg font-black text-indigo-800">
              {memberInitial(member)}
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-bold text-slate-900">
                {memberDisplayName(member)}
              </p>
              {member.email ? (
                <p className="truncate text-xs text-slate-500">{member.email}</p>
              ) : null}
            </div>
            <div className="ml-auto hidden shrink-0 text-right sm:block">
              <p className="text-[10px] font-bold uppercase text-slate-400">
                {translate('ep.permissions.summary')}
              </p>
              <p className="text-xs font-semibold text-slate-700">
                {translate('ep.permissions.summaryApps', {
                  app: appEnabledCount,
                  appTotal: COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.length,
                })}
                <span className="mx-1 text-slate-300">·</span>
                {translate('ep.permissions.summaryManagers', {
                  mgr: managerEnabledCount,
                  mgrTotal: MANAGER_OPTIONS.length,
                })}
              </p>
            </div>
          </div>

          <SegmentedControl
            fullWidth
            value={tab}
            onChange={setTab}
            activeClassName="bg-white text-indigo-700 shadow-xs"
            aria-label={translate('ep.permissions.title')}
            options={[
              { value: 'apps', label: translate('ep.staffAccess.sheet.tabApps') },
              { value: 'duties', label: translate('ep.staffAccess.sheet.tabDuties') },
              { value: 'final', label: translate('ep.staffAccess.sheet.tabFinal') },
            ]}
          />

          {tab === 'apps' ? (
            <FeaturePermissionSection
              title={translate('ep.permissions.appUsage.section')}
              hint={translate('ep.permissions.appUsage.hint')}
              countLabel={translate('ep.permissions.appUsage.count', {
                enabled: appEnabledCount,
                total: COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.length,
              })}
            >
              <div className="flex flex-wrap gap-2 pb-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  isLoading={bulkBusy}
                  className="border-indigo-200 bg-indigo-50 text-indigo-800"
                  onClick={() => void applyAllAppUsage(true)}
                >
                  {translate('ep.permissions.appUsage.enableAll')}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={busy}
                  onClick={() => void applyAllAppUsage(false)}
                >
                  {translate('ep.permissions.appUsage.disableAll')}
                </Button>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS.map((opt) => (
                  <FeaturePermissionToggleRow
                    key={opt.key}
                    option={opt}
                    compact
                    enabled={isCompanyAppUsageToggleEnabled(
                      member.feature_permissions,
                      opt.key
                    )}
                    busy={savingKey === opt.key}
                    effectiveState={
                      opt.appId && accessInput
                        ? describeAppPermissionEffectiveState(opt.appId, accessInput)
                        : undefined
                    }
                    onToggle={(next) => void setPermission(opt.key, next)}
                  />
                ))}
              </div>
            </FeaturePermissionSection>
          ) : null}

          {tab === 'duties' ? (
            <FeaturePermissionSection
              title={translate('ep.permissions.manager.section')}
              hint={translate('ep.permissions.manager.hint')}
              countLabel={translate('ep.permissions.manager.count', {
                enabled: managerEnabledCount,
                total: MANAGER_OPTIONS.length,
              })}
            >
              {isSelf ? (
                <p className="mb-2 rounded-xl border border-amber-100 bg-amber-50/80 p-2.5 text-[11px] text-amber-900">
                  {translate('ep.permissions.selfDutyLocked')}
                </p>
              ) : null}
              {MANAGER_OPTIONS.map((opt) => (
                <FeaturePermissionToggleRow
                  key={opt.key}
                  option={opt}
                  enabled={isFeaturePermissionGranted(member.feature_permissions, opt.key)}
                  busy={savingKey === opt.key || isSelf}
                  onToggle={(next) => void setPermission(opt.key, next)}
                />
              ))}
            </FeaturePermissionSection>
          ) : null}

          {tab === 'final' ? (
            <div className="space-y-3">
              <p className="text-[11px] leading-snug text-slate-500">
                {translate('ep.staffAccess.sheet.finalHint')}
              </p>
              <ul className="space-y-2">
                {assignableApps.map((app) => {
                  const ok = canAccessCompanyApp(app.id, accessInput);
                  const state = describeAppPermissionEffectiveState(app.id, accessInput);
                  return (
                    <li
                      key={app.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 ${
                        ok
                          ? 'border-emerald-200 bg-emerald-50/60'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">{app.label}</p>
                        <p className="text-[10px] font-semibold text-slate-500">
                          {translate(
                            state === 'granted'
                              ? 'ep.permissions.state.granted'
                              : state === 'denied'
                                ? 'ep.permissions.state.denied'
                                : state === 'role'
                                  ? 'ep.permissions.state.role'
                                  : 'ep.permissions.state.unset'
                          )}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-md px-2 py-1 text-[10px] font-bold ${
                          ok ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {ok
                          ? translate('ep.staffAccess.sheet.finalYes')
                          : translate('ep.staffAccess.sheet.finalNo')}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <p className="flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50/80 p-3 text-[11px] leading-snug text-amber-900">
            <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden />
            {translate('ep.permissions.adminNote')}
          </p>
          <details className="rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-[11px] text-slate-600">
            <summary className="min-h-11 cursor-pointer list-none font-semibold text-slate-700">
              자세히 보기
            </summary>
            <p className="mt-2 leading-relaxed">{translate('ep.permissions.helpDetails')}</p>
          </details>
          {isSelf ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
              {translate('ep.permissions.selfRefreshHint')}
            </p>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
