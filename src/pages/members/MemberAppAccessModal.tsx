import React, { useEffect, useMemo, useState } from 'react';
import { useTranslate } from '@refinedev/core';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { ToggleSwitch } from '@/shared/components/ui/ToggleSwitch';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { ContentFadeIn } from '@/shared/components/ui/ContentFadeIn';
import { showToast } from '@/shared/feedback/uiFeedback';
import { isOmnipotentOrgRole } from '@/core/auth/permissionsRole';
import { memberDisplayLabel } from '@/core/organizations/orgChartPrimitives';
import { grantMemberFeaturePermission } from '@/core/organizations/services/dynamicRoleService';
import type { DynamicMemberRow } from '@/core/organizations/services/dynamicRoleService';
import {
  companyAppAccessFeatureKey,
  isCompanyAppUsageToggleEnabled,
  isFeaturePermissionGranted,
  patchFeaturePermissionMap,
} from '@/pages/workspace/companyAppAccess';
import { getPublishedCompanyApp } from '@/pages/workspace/publishedCompanyApps';

const MBO_USAGE_KEY = companyAppAccessFeatureKey('mbo');
const GRIEVANCES_USAGE_KEY = companyAppAccessFeatureKey('grievances');
/** 노경 건의함 담당 직무 키 */
const GRIEVANCES_DUTY_KEY = 'grievances_manage';

type ModalTab = 'usage' | 'duty';

type Draft = {
  mboUsage: boolean;
  grievancesUsage: boolean;
  grievancesDuty: boolean;
};

type Props = {
  member: DynamicMemberRow | null;
  onClose: () => void;
  /** 저장 후 갱신된 feature_permissions 를 가진 멤버 */
  onSaved: (member: DynamicMemberRow) => void;
};

function draftFromMember(member: DynamicMemberRow): Draft {
  const fp = member.feature_permissions;
  return {
    mboUsage: isCompanyAppUsageToggleEnabled(fp, MBO_USAGE_KEY),
    grievancesUsage: isCompanyAppUsageToggleEnabled(fp, GRIEVANCES_USAGE_KEY),
    grievancesDuty: isFeaturePermissionGranted(fp, GRIEVANCES_DUTY_KEY),
  };
}

/**
 * 임직원 행에서 여는 경량 앱 이용·담당 모달.
 * 탭: 앱 이용(MBO·노경) / 담당자 권한(노경만). 저장은 한 번에.
 */
export function MemberAppAccessModal({
  member,
  onClose,
  onSaved,
}: Props): React.JSX.Element {
  const translate = useTranslate();
  const [tab, setTab] = useState<ModalTab>('usage');
  const [draft, setDraft] = useState<Draft>({
    mboUsage: false,
    grievancesUsage: false,
    grievancesDuty: false,
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!member) return;
    setDraft(draftFromMember(member));
    setTab('usage');
  }, [member]);

  const mboLabel = getPublishedCompanyApp('mbo').label;
  const grievancesLabel = getPublishedCompanyApp('grievances').label;
  const omnipotent = Boolean(member && isOmnipotentOrgRole(member.role));

  const dirty = useMemo(() => {
    if (!member || omnipotent) return false;
    const base = draftFromMember(member);
    return (
      base.mboUsage !== draft.mboUsage ||
      base.grievancesUsage !== draft.grievancesUsage ||
      base.grievancesDuty !== draft.grievancesDuty
    );
  }, [member, draft, omnipotent]);

  async function handleSave() {
    if (!member || omnipotent) return;
    const base = draftFromMember(member);
    const ops: Array<{ key: string; enabled: boolean }> = [];
    if (base.mboUsage !== draft.mboUsage) {
      ops.push({ key: MBO_USAGE_KEY, enabled: draft.mboUsage });
    }
    if (base.grievancesUsage !== draft.grievancesUsage) {
      ops.push({ key: GRIEVANCES_USAGE_KEY, enabled: draft.grievancesUsage });
    }
    if (base.grievancesDuty !== draft.grievancesDuty) {
      ops.push({ key: GRIEVANCES_DUTY_KEY, enabled: draft.grievancesDuty });
    }
    if (ops.length === 0) {
      onClose();
      return;
    }

    setSubmitting(true);
    try {
      let nextFp = member.feature_permissions ?? {};
      for (const op of ops) {
        await grantMemberFeaturePermission(member.id, op.key, op.enabled);
        nextFp = patchFeaturePermissionMap(nextFp, op.key, op.enabled);
      }
      onSaved({ ...member, feature_permissions: nextFp });
      showToast(translate('ep.members.appAccessModal.saved'), 'success');
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : translate('ep.members.appAccessModal.saveFailed'),
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      isOpen={Boolean(member)}
      onClose={onClose}
      title={translate('ep.members.appAccessModal.title')}
      description={
        member
          ? translate('ep.members.appAccessModal.description', {
              name: memberDisplayLabel(member),
            })
          : undefined
      }
      maxWidth="md"
      intent="form"
      footer={
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={submitting}>
            {translate('buttons.cancel')}
          </Button>
          {!omnipotent ? (
            <Button
              type="button"
              onClick={() => void handleSave()}
              isLoading={submitting}
              disabled={submitting || !dirty}
              data-testid="member-app-access-save"
            >
              {translate('ep.members.appAccessModal.save')}
            </Button>
          ) : null}
        </div>
      }
    >
      {member ? (
        <div className="space-y-4" data-testid="member-app-access-modal">
          {omnipotent ? (
            <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-600">
              {translate('ep.members.appAccessModal.omnipotentHint')}
            </p>
          ) : (
            <>
              <SegmentedControl
                value={tab}
                onChange={setTab}
                fullWidth
                aria-label={translate('ep.members.appAccessModal.title')}
                options={[
                  {
                    value: 'usage',
                    label: translate('ep.members.appAccessModal.tabUsage'),
                  },
                  {
                    value: 'duty',
                    label: translate('ep.members.appAccessModal.tabDuty'),
                  },
                ]}
              />

              <ContentFadeIn motionKey={tab}>
                {tab === 'usage' ? (
                  <ul className="m-0 list-none space-y-3 p-0">
                    <li className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900">{mboLabel}</p>
                        <p className="text-[11px] text-slate-500">
                          {translate('ep.members.appAccessModal.usageOnly')}
                        </p>
                      </div>
                      <ToggleSwitch
                        enabled={draft.mboUsage}
                        disabled={submitting}
                        ariaLabel={`${mboLabel} ${translate('ep.members.appAccessModal.usage')}`}
                        onChange={(enabled) => setDraft((d) => ({ ...d, mboUsage: enabled }))}
                      />
                    </li>
                    <li className="rounded-xl border border-slate-200 px-3 py-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">{grievancesLabel}</p>
                          <p className="text-[11px] text-slate-500">
                            {translate('ep.members.appAccessModal.usage')}
                          </p>
                        </div>
                        <ToggleSwitch
                          enabled={draft.grievancesUsage}
                          disabled={submitting}
                          ariaLabel={`${grievancesLabel} ${translate('ep.members.appAccessModal.usage')}`}
                          onChange={(enabled) =>
                            setDraft((d) => ({
                              ...d,
                              grievancesUsage: enabled,
                              /** 이용 해제 시 담당자도 함께 해제 */
                              grievancesDuty: enabled ? d.grievancesDuty : false,
                            }))
                          }
                        />
                      </div>
                      {draft.grievancesDuty ? (
                        <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] text-amber-700">
                          {translate('ep.members.appAccessModal.usageOffClearsDuty')}
                        </p>
                      ) : null}
                    </li>
                  </ul>
                ) : (
                  <div className="space-y-3">
                    <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[12px] leading-relaxed text-slate-600">
                      {translate('ep.members.appAccessModal.dutyTabHint')}
                    </p>
                    <ul className="m-0 list-none space-y-3 p-0">
                      <li className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900">
                            {translate('ep.members.appAccessModal.grievanceDuty')}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            {translate('ep.members.appAccessModal.grievanceDutyHint')}
                          </p>
                        </div>
                        <ToggleSwitch
                          enabled={draft.grievancesDuty}
                          disabled={submitting}
                          ariaLabel={translate('ep.members.appAccessModal.grievanceDuty')}
                          onChange={(enabled) =>
                            setDraft((d) => ({
                              ...d,
                              grievancesDuty: enabled,
                              /** 담당자 지정 시 앱 이용도 함께 허용 */
                              grievancesUsage: enabled ? true : d.grievancesUsage,
                            }))
                          }
                        />
                      </li>
                    </ul>
                  </div>
                )}
              </ContentFadeIn>
            </>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
