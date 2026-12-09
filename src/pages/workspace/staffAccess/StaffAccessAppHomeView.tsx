import React, { useEffect, useMemo, useState } from 'react';
import { Users } from 'lucide-react';
import { useTranslate } from '@refinedev/core';
import { showToast } from '@/shared/feedback/uiFeedback';
import { Button } from '@/shared/components/ui/Button';
import { SearchField } from '@/shared/components/ui/SearchField';
import { ContentFadeIn } from '@/shared/components/ui/ContentFadeIn';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { ToggleSwitch } from '@/shared/components/ui/ToggleSwitch';
import { grantMemberFeaturePermission } from '@/core/organizations/services/dynamicRoleService';
import type {
  DynamicMemberRow,
  DynamicRoleRow,
} from '@/core/organizations/services/dynamicRoleService';
import { isOmnipotentOrgRole } from '@/core/auth/permissionsRole';
import {
  COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS,
  buildCompanyAppAccessInputForMember,
  canAccessCompanyApp,
  describeAppPermissionEffectiveState,
  isCompanyAppUsageToggleEnabled,
  isFeaturePermissionGranted,
  patchFeaturePermissionMap,
  type CompanyAppFeatureAssignmentOption,
} from '@/pages/workspace/companyAppAccess';
import type { PublishedCompanyAppId } from '@/pages/workspace/publishedCompanyApps';
import { memberDisplayName, memberInitial } from '@/pages/members/memberFeaturePermissionShared';
import { computeStaffAccessFeatureKpis } from './staffAccessKpiEngine';
import { ORG_ADMIN_MEMBERS } from './staffAccessNav';

type MemberFilter = 'all' | 'without' | 'with';

export type StaffAccessGrantMode = 'apps' | 'duties';

type Props = {
  members: DynamicMemberRow[];
  roles?: readonly DynamicRoleRow[];
  options?: readonly CompanyAppFeatureAssignmentOption[];
  mode?: StaffAccessGrantMode;
  initialAppId?: PublishedCompanyAppId | null;
  initialFeatureKey?: string | null;
  intentGrant?: boolean;
  onError: (message: string) => void;
  onMembersUpdated: (updater: (prev: DynamicMemberRow[]) => DynamicMemberRow[]) => void;
  onOpenMember: (memberId: string, appId: PublishedCompanyAppId | null) => void;
  /** 앱/직무 칩 변경 시 URL 동기화 */
  onFeatureKeyChange?: (key: string, appId: PublishedCompanyAppId | null) => void;
  /** sticky intent=grant 해제 (필터 칩 변경 등) */
  onClearIntent?: () => void;
};

export function StaffAccessAppHomeView({
  members,
  roles = [],
  options = COMPANY_APP_USAGE_ASSIGNMENT_OPTIONS,
  mode = 'apps',
  initialAppId,
  initialFeatureKey,
  intentGrant,
  onError,
  onMembersUpdated,
  onOpenMember,
  onFeatureKeyChange,
  onClearIntent,
}: Props): React.JSX.Element {
  const translate = useTranslate();
  const activeMembers = useMemo(
    () => members.filter((m) => m.is_active !== false),
    [members]
  );

  const initialKey =
    (initialFeatureKey && options.some((o) => o.key === initialFeatureKey)
      ? initialFeatureKey
      : null) ??
    options.find((o) => o.appId === initialAppId)?.key ??
    options[0]?.key ??
    '';

  const [featureKey, setFeatureKey] = useState(initialKey);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [memberSearch, setMemberSearch] = useState('');
  const [listFilter, setListFilter] = useState<MemberFilter>(
    intentGrant ? 'without' : 'all'
  );
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    if (initialFeatureKey && options.some((o) => o.key === initialFeatureKey)) {
      setFeatureKey(initialFeatureKey);
      return;
    }
    if (!initialAppId) return;
    const key = options.find((o) => o.appId === initialAppId)?.key;
    if (key) setFeatureKey(key);
  }, [initialAppId, initialFeatureKey, options]);

  useEffect(() => {
    if (intentGrant) setListFilter('without');
  }, [intentGrant]);

  const selectedFeature = options.find((o) => o.key === featureKey) ?? options[0];

  const selectedLabel = selectedFeature
    ? translate(selectedFeature.labelKey, selectedFeature.label)
    : '';

  const roleById = useMemo(() => new Map(roles.map((r) => [r.id, r])), [roles]);

  function memberAccessInput(member: DynamicMemberRow) {
    const role = member.organization_role_id
      ? roleById.get(member.organization_role_id)
      : undefined;
    return buildCompanyAppAccessInputForMember(member, role?.permissions ?? null);
  }

  /** 앱 모드: 런타임 진입 가능 여부. 직무 모드: 해당 키 명시 부여 */
  function memberEffectivelyAllowed(member: DynamicMemberRow): boolean {
    if (!selectedFeature) return false;
    if (mode === 'apps' && selectedFeature.appId) {
      if (isOmnipotentOrgRole(member.role)) return true;
      return canAccessCompanyApp(selectedFeature.appId, memberAccessInput(member));
    }
    return isFeaturePermissionGranted(member.feature_permissions, selectedFeature.key);
  }

  function memberRowBadge(member: DynamicMemberRow): 'granted' | 'duty' | 'omnipotent' | 'none' {
    if (!selectedFeature) return 'none';
    if (isOmnipotentOrgRole(member.role)) return 'omnipotent';
    if (mode === 'apps' && selectedFeature.appId) {
      const state = describeAppPermissionEffectiveState(
        selectedFeature.appId,
        memberAccessInput(member)
      );
      if (state === 'granted') return 'granted';
      if (state === 'role') return 'duty';
      return 'none';
    }
    return isFeaturePermissionGranted(member.feature_permissions, selectedFeature.key)
      ? 'granted'
      : 'none';
  }

  const kpis = useMemo(() => {
    if (!selectedFeature?.key) {
      return { granted: 0, without: 0, denied: 0, activeTotal: activeMembers.length };
    }
    if (mode === 'apps' && selectedFeature.appId) {
      let granted = 0;
      for (const m of activeMembers) {
        if (memberEffectivelyAllowed(m)) granted += 1;
      }
      return {
        granted,
        without: activeMembers.length - granted,
        denied: 0,
        activeTotal: activeMembers.length,
      };
    }
    return computeStaffAccessFeatureKpis(activeMembers, selectedFeature.key);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- helpers close over selectedFeature/roles
  }, [activeMembers, selectedFeature?.key, selectedFeature?.appId, mode, roleById]);

  const filteredMembers = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return activeMembers.filter((m) => {
      const allowed = memberEffectivelyAllowed(m);
      if (listFilter === 'with' && !allowed) return false;
      if (listFilter === 'without' && allowed) return false;
      if (!q) return true;
      const name = memberDisplayName(m).toLowerCase();
      return (
        name.includes(q) || m.email?.toLowerCase().includes(q) || m.user_id.toLowerCase().includes(q)
      );
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeMembers, listFilter, memberSearch, selectedFeature, roleById, mode]);

  function selectFeature(opt: CompanyAppFeatureAssignmentOption) {
    setFeatureKey(opt.key);
    setSelectedIds(new Set());
    setListFilter('all');
    onFeatureKeyChange?.(opt.key, opt.appId ?? null);
  }

  function toggleMember(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectIds(ids: string[]) {
    setSelectedIds(new Set(ids));
  }

  function patchLocalMembers(memberIds: readonly string[], enabled: boolean) {
    if (!selectedFeature) return;
    const idSet = new Set(memberIds);
    onMembersUpdated((prev) =>
      prev.map((m) => {
        if (!idSet.has(m.id)) return m;
        return {
          ...m,
          feature_permissions: patchFeaturePermissionMap(
            m.feature_permissions,
            selectedFeature.key,
            enabled
          ),
        };
      })
    );
  }

  async function setMemberPermission(memberId: string, enabled: boolean) {
    if (!selectedFeature) return;
    const rowKey = `${memberId}:${selectedFeature.key}`;
    setBusyKey(rowKey);
    try {
      await grantMemberFeaturePermission(memberId, selectedFeature.key, enabled);
      patchLocalMembers([memberId], enabled);
    } catch (err) {
      onError(err instanceof Error ? err.message : translate('ep.permissions.saveError'));
    } finally {
      setBusyKey(null);
    }
  }

  async function applyBulk(enabled: boolean) {
    if (!selectedFeature || selectedIds.size === 0) {
      onError(translate('ep.members.bulk.needSelection'));
      return;
    }
    setBulkBusy(true);
    const ids = Array.from(selectedIds);
    const results = await Promise.allSettled(
      ids.map(async (memberId) => {
        await grantMemberFeaturePermission(memberId, selectedFeature.key, enabled);
        return memberId;
      })
    );
    const succeededIds = results
      .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled')
      .map((r) => r.value);
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');

    if (succeededIds.length > 0) {
      patchLocalMembers(succeededIds, enabled);
    }
    setBulkBusy(false);

    if (failures.length === 0) {
      showToast(
        translate('ep.members.bulk.success', {
          label: selectedLabel,
          count: succeededIds.length,
          action: enabled
            ? translate('ep.staffAccess.bulk.actionAllow')
            : translate('ep.staffAccess.bulk.actionClear'),
        }),
        'success'
      );
      setSelectedIds(new Set());
      return;
    }

    const firstReason =
      failures[0]?.reason instanceof Error
        ? failures[0].reason.message
        : translate('ep.members.bulk.failGeneric');
    onError(
      translate('ep.members.bulk.partialFail', {
        total: ids.length,
        failed: failures.length,
        reason: firstReason,
      })
    );
  }

  async function grantAllActive() {
    if (!selectedFeature || activeMembers.length === 0) return;
    setBulkBusy(true);
    const ids = activeMembers.map((m) => m.id);
    const results = await Promise.allSettled(
      ids.map(async (memberId) => {
        await grantMemberFeaturePermission(memberId, selectedFeature.key, true);
        return memberId;
      })
    );
    const succeededIds = results
      .filter((r): r is PromiseFulfilledResult<string> => r.status === 'fulfilled')
      .map((r) => r.value);
    const failures = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (succeededIds.length > 0) {
      patchLocalMembers(succeededIds, true);
    }
    setBulkBusy(false);
    if (failures.length === 0) {
      showToast(
        translate('ep.staffAccess.bulk.grantAllSuccess', {
          label: selectedLabel,
          count: succeededIds.length,
        }),
        'success'
      );
      return;
    }
    onError(
      translate('ep.members.bulk.partialFail', {
        total: ids.length,
        failed: failures.length,
        reason:
          failures[0]?.reason instanceof Error
            ? failures[0].reason.message
            : translate('ep.members.bulk.failGeneric'),
      })
    );
  }

  const stepLabel =
    mode === 'duties'
      ? translate('ep.staffAccess.duties.stepDuty')
      : translate('ep.members.bulk.stepApp');
  const busy = bulkBusy || busyKey !== null;

  return (
    <div
      className="space-y-4"
      data-testid={mode === 'duties' ? 'staff-access-duties-home' : 'staff-access-admin-home'}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-bold text-indigo-800">
          {translate('ep.staffAccess.home.kpiGranted', { n: kpis.granted })}
        </span>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[11px] font-bold text-slate-700">
          {translate('ep.staffAccess.home.kpiWithout', { n: kpis.without })}
        </span>
        <div className="ml-auto">
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || activeMembers.length === 0 || kpis.without === 0}
            leftIcon={<Users className="h-3.5 w-3.5" />}
            onClick={() => void grantAllActive()}
          >
            {translate('ep.staffAccess.bulk.grantAll')}
          </Button>
        </div>
      </div>

      {mode === 'apps' ? (
        <div className="space-y-2">
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] leading-snug text-slate-600">
            {translate('ep.staffAccess.assign.dutyHint')}
          </p>
          <details className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-[11px] text-slate-600">
            <summary className="min-h-11 cursor-pointer list-none font-semibold text-slate-700">
              자세히 보기
            </summary>
            <p className="mt-2 leading-relaxed">{translate('ep.staffAccess.assign.helpDetails')}</p>
          </details>
        </div>
      ) : null}

      <div>
        <p className="text-xs font-bold text-slate-700">{stepLabel}</p>
        <div
          className="mt-2 flex gap-2 overflow-x-auto pb-1 snap-x snap-mandatory"
          role="listbox"
          aria-label={stepLabel}
        >
          {options.map((opt) => {
            const active = opt.key === featureKey;
            /** 앱 모드: 실효 접근 수 / 직무 모드: 명시 부여 수 */
            const count =
              mode === 'apps' && opt.appId
                ? activeMembers.filter((m) => {
                    if (isOmnipotentOrgRole(m.role)) return true;
                    return canAccessCompanyApp(opt.appId!, memberAccessInput(m));
                  }).length
                : activeMembers.filter((m) =>
                    isFeaturePermissionGranted(m.feature_permissions, opt.key)
                  ).length;
            return (
              <Button
                key={opt.key}
                type="button"
                role="option"
                aria-selected={active}
                variant={active ? 'secondary' : 'outline'}
                disabled={busy}
                className={`min-h-11 h-auto shrink-0 snap-start flex-col items-start px-3 py-2 text-left ${
                  active ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200' : ''
                }`}
                onClick={() => selectFeature(opt)}
              >
                <span className="block text-xs font-bold text-slate-900">
                  {translate(opt.labelKey, opt.label)}
                </span>
                <span className="mt-0.5 block text-[10px] font-normal text-slate-500">
                  {translate('ep.members.bulk.grantedCount', { granted: count })}
                </span>
              </Button>
            );
          })}
        </div>
      </div>

      <div>
        <SearchField
          type="search"
          value={memberSearch}
          disabled={busy}
          onChange={setMemberSearch}
          placeholder={translate('ep.members.bulk.searchPlaceholder')}
        />

        <div className="mt-2 flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={busy || filteredMembers.length === 0}
            onClick={() => selectIds(filteredMembers.map((m) => m.id))}
          >
            {translate('ep.members.bulk.selectAll', { count: filteredMembers.length })}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            onClick={() => selectIds(filteredMembers.filter((m) => !memberEffectivelyAllowed(m)).map((m) => m.id))}
          >
            {translate('ep.members.bulk.selectWithout')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={busy || selectedIds.size === 0}
            onClick={() => setSelectedIds(new Set())}
          >
            {translate('ep.members.bulk.clearSelection')}
          </Button>
        </div>

        <div className="mt-2">
          <SegmentedControl
            fullWidth
            value={listFilter}
            onChange={(next) => {
              setListFilter(next);
              if (intentGrant) onClearIntent?.();
            }}
            aria-label={translate('ep.members.bulk.stepMembers')}
            activeClassName="bg-white text-slate-900 shadow-xs"
            options={[
              { value: 'all', label: translate('ep.members.bulk.filterAll') },
              { value: 'with', label: translate('ep.staffAccess.filter.allowed') },
              { value: 'without', label: translate('ep.staffAccess.filter.notAllowed') },
            ]}
          />
        </div>

        <ContentFadeIn motionKey={`${featureKey}-${listFilter}`} className="mt-3">
          <ul className="max-h-[min(52vh,480px)] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 bg-white">
            {filteredMembers.length === 0 ? (
              <li className="space-y-2 py-8 text-center text-xs text-slate-500">
                <p>{translate('ep.members.bulk.emptyList')}</p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => window.location.assign(ORG_ADMIN_MEMBERS)}
                >
                  {translate('ep.members.emptyCtaProvision')}
                </Button>
              </li>
            ) : (
              filteredMembers.map((member) => {
                const checked = selectedIds.has(member.id);
                const explicitGranted = selectedFeature
                  ? mode === 'apps'
                    ? isCompanyAppUsageToggleEnabled(
                        member.feature_permissions,
                        selectedFeature.key
                      )
                    : isFeaturePermissionGranted(
                        member.feature_permissions,
                        selectedFeature.key
                      )
                  : false;
                const badge = memberRowBadge(member);
                const rowBusy =
                  busyKey === `${member.id}:${selectedFeature?.key ?? ''}` || bulkBusy;
                /** 전권은 토글 불필요. 담당만으로 허용이어도 명시 차단은 가능 */
                const toggleLocked = badge === 'omnipotent';
                return (
                  <li
                    key={member.id}
                    className={`flex items-center gap-2 px-2 py-1.5 ${
                      checked ? 'bg-indigo-50/70' : ''
                    }`}
                  >
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => toggleMember(member.id)}
                      className="flex h-auto min-h-11 min-w-0 flex-1 items-center justify-start gap-3 rounded-lg px-1 text-left font-normal"
                      aria-pressed={checked}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-700">
                        {memberInitial(member)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-slate-900">
                          {memberDisplayName(member)}
                        </span>
                        {member.email ? (
                          <span className="block truncate text-[10px] text-slate-400">
                            {member.email}
                          </span>
                        ) : null}
                      </span>
                      {badge === 'duty' ? (
                        <span
                          className="shrink-0 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-800"
                          title={translate('ep.staffAccess.row.toggleLockedHint')}
                        >
                          {translate('ep.staffAccess.row.viaRoleDuty')}
                        </span>
                      ) : badge === 'omnipotent' ? (
                        <span className="shrink-0 rounded-md bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-800">
                          {translate('ep.staffAccess.my.dutyOmnipotent')}
                        </span>
                      ) : null}
                    </Button>
                    <ToggleSwitch
                      enabled={explicitGranted}
                      disabled={rowBusy || toggleLocked}
                      ariaLabel={
                        toggleLocked && badge === 'duty'
                          ? translate('ep.staffAccess.row.toggleLockedHint')
                          : translate('ep.staffAccess.row.allowToggle', {
                              name: memberDisplayName(member),
                              label: selectedLabel,
                            })
                      }
                      onChange={(next) => void setMemberPermission(member.id, next)}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      className="shrink-0 text-[11px] text-indigo-700"
                      onClick={() => onOpenMember(member.id, selectedFeature?.appId ?? null)}
                    >
                      {translate('ep.staffAccess.home.openMember')}
                    </Button>
                  </li>
                );
              })
            )}
          </ul>
        </ContentFadeIn>
      </div>

      <div className="sticky bottom-0 z-10 -mx-1 border-t border-slate-200 bg-white/95 px-1 py-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-[11px] text-slate-500">
            {translate('ep.members.bulk.footerIdle', {
              selected: selectedIds.size,
              active: activeMembers.length,
            })}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={bulkBusy || selectedIds.size === 0}
              onClick={() => void applyBulk(false)}
            >
              {translate('ep.staffAccess.bulk.clearSelected')}
            </Button>
            <Button
              variant="primary"
              isLoading={bulkBusy}
              disabled={selectedIds.size === 0}
              onClick={() => void applyBulk(true)}
            >
              {translate('ep.staffAccess.bulk.allowSelected')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
