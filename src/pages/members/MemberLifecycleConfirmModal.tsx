import React from 'react';
import { AlertTriangle, Power, Trash2, UserCheck } from 'lucide-react';
import { useTranslate } from '@refinedev/core';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import type { DynamicMemberRow } from '@/core/organizations/services/dynamicRoleService';
import { memberDisplayName } from './memberFeaturePermissionShared';

export type MemberLifecycleAction = 'deactivate' | 'activate' | 'delete';

type Props = {
  member: DynamicMemberRow | null;
  action: MemberLifecycleAction | null;
  submitting: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

function actionIcon(action: MemberLifecycleAction) {
  if (action === 'activate') return UserCheck;
  if (action === 'deactivate') return Power;
  return Trash2;
}

/**
 * 임직원 활성/비활성·삭제 확인 모달.
 */
export function MemberLifecycleConfirmModal({
  member,
  action,
  submitting,
  onClose,
  onConfirm,
}: Props): React.JSX.Element {
  const translate = useTranslate();
  const open = Boolean(member && action);
  const Icon = action ? actionIcon(action) : AlertTriangle;
  const intentDestructive = action === 'deactivate' || action === 'delete';

  const titleKey =
    action === 'activate'
      ? 'ep.members.lifecycle.activateTitle'
      : action === 'deactivate'
        ? 'ep.members.lifecycle.deactivateTitle'
        : 'ep.members.lifecycle.deleteTitle';
  const bodyKey =
    action === 'activate'
      ? 'ep.members.lifecycle.activateBody'
      : action === 'deactivate'
        ? 'ep.members.lifecycle.deactivateBody'
        : 'ep.members.lifecycle.deleteBody';
  const confirmKey =
    action === 'activate'
      ? 'ep.members.lifecycle.activateConfirm'
      : action === 'deactivate'
        ? 'ep.members.lifecycle.deactivateConfirm'
        : 'ep.members.lifecycle.deleteConfirm';

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={translate(titleKey)}
      maxWidth="md"
      intent="form"
      footer={
        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="outline" disabled={submitting} onClick={onClose}>
            {translate('buttons.cancel')}
          </Button>
          <Button
            type="button"
            variant={intentDestructive ? 'destructive' : 'primary'}
            disabled={submitting}
            isLoading={submitting}
            onClick={onConfirm}
            data-testid="member-lifecycle-confirm"
          >
            {translate(confirmKey)}
          </Button>
        </div>
      }
    >
      {member && action ? (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
                intentDestructive
                  ? 'bg-rose-100 text-rose-600'
                  : 'bg-emerald-100 text-emerald-700'
              }`}
            >
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-900">{translate(titleKey)}</p>
              <p className="font-mono text-xs text-slate-500">
                {translate('ep.members.lifecycle.target', {
                  name: memberDisplayName(member),
                })}
              </p>
            </div>
          </div>
          <div
            className={`rounded-xl border p-4 text-sm font-medium ${
              intentDestructive
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-emerald-200 bg-emerald-50 text-emerald-900'
            }`}
          >
            {translate(bodyKey)}
          </div>
        </div>
      ) : null}
    </Modal>
  );
}
