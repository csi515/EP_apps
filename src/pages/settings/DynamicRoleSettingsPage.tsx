import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { confirmAction } from '@/shared/feedback/uiFeedback';
import { ArrowDown, ArrowUp, Shield } from 'lucide-react';
import { useTranslate } from '@refinedev/core';
import { StorageService } from '@/services/storage';
import {
  deleteDynamicRole,
  listDynamicRoles,
  listRoleMembers,
  saveDynamicRole,
  type DynamicMemberRow,
  type DynamicRoleRow,
} from '@/core/organizations/services/dynamicRoleService';
import {
  peerRankOrderIds,
  planAdjacentRankMove,
  sortRolesByRankOrder,
} from '@/core/organizations/orgRankOrderEngine';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { useAuthorization } from '@/hooks/useAuthorization';
import {
  buildAccessMemberFromActiveUser,
  canManageRoles,
  EMPTY_ROLE_PERMISSIONS,
  normalizeRolePermissions,
  type RolePermissionMap,
} from '@/domain/permissions';
import { isOmnipotentOrgRole } from '@/core/auth/permissionsRole';
import { resolveActiveCapabilityIds } from '@/domain/permissionVisibility';
import { RolePermissionMatrix } from './RolePermissionMatrix';
import { OrganizationPositionTitlesPanel } from './OrganizationPositionTitlesPanel';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { FormField } from '@/shared/components/ui/FormField';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';

type RoleRow = DynamicRoleRow;
type MemberRow = DynamicMemberRow;

export function AccessDeniedBanner() {
  return (
    <div
      role="alert"
      data-testid="forbidden-banner"
      className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
    >
      403 Forbidden. 이 직급에는 해당 화면 권한이 없습니다.
    </div>
  );
}

export function FinanceRouteGate({ children }: { children: ReactNode }) {
  const { role } = useAuthorization();
  let flags = null;
  try {
    const stored = StorageService.getActiveUser()?.customRole?.permissions;
    flags = normalizeRolePermissions(stored);
  } catch {
    flags = null;
  }
  if (!isOmnipotentOrgRole(role) && flags && flags.billing_invoices !== true) {
    return <AccessDeniedBanner />;
  }
  return <>{children}</>;
}

export function DynamicRoleSettingsPage() {
  const translate = useTranslate();
  const { currentOrganization, activeCapabilities, hiddenCapabilities } = useOrganization();
  const { role } = useAuthorization();
  const orgId = currentOrganization?.id ?? '';
  const [roles, setRoles] = useState<RoleRow[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([]);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [rankOrder, setRankOrder] = useState(100);
  const [permissions, setPermissions] = useState<RolePermissionMap>(EMPTY_ROLE_PERMISSIONS);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pageTab, setPageTab] = useState<'ranks' | 'positions'>('ranks');

  const activeUser = StorageService.getActiveUser();
  const accessMember = {
    ...buildAccessMemberFromActiveUser(activeUser),
    role: activeUser?.role ?? role,
  };
  // 직급 템플릿(권한 묶음) 편집은 관리자(admin)만 — roles:assign 위임자는 임직원 행에서 직급을 '부여'만 한다.
  // 서버 RLS(057→059)도 organization_roles 직접 쓰기를 admin 으로 제한한다.
  const canManage = canManageRoles(accessMember) && isOmnipotentOrgRole(accessMember.role);
  const scopedCapIds = useMemo(
    () => resolveActiveCapabilityIds(activeCapabilities, hiddenCapabilities),
    [activeCapabilities, hiddenCapabilities],
  );
  const sortedRoles = useMemo(() => sortRolesByRankOrder(roles), [roles]);
  const peerIds = useMemo(() => peerRankOrderIds(roles), [roles]);

  async function reload() {
    if (!orgId) return;
    try {
      setRoles(await listDynamicRoles(orgId));
      setMembers(await listRoleMembers(orgId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '조회에 실패했습니다.');
    }
  }

  useEffect(() => {
    void reload();
  }, [orgId]);

  function openCreate() {
    const maxOrder = roles.reduce((max, r) => Math.max(max, r.rank_order ?? 0), 0);
    setEditingId(null);
    setName('');
    setRankOrder(maxOrder + 100);
    setPermissions(EMPTY_ROLE_PERMISSIONS);
    setOpen(true);
  }

  function openEdit(roleRow: RoleRow) {
    setEditingId(roleRow.id);
    setName(roleRow.name);
    setRankOrder(roleRow.rank_order ?? 100);
    setPermissions(roleRow.permissions);
    setOpen(true);
  }

  async function saveRole() {
    if (!orgId || !name.trim()) return;
    setSaving(true);
    setError('');
    try {
      await saveDynamicRole({
        organizationId: orgId,
        id: editingId,
        name: name.trim(),
        permissions,
        rankOrder,
      });
      setOpen(false);
      setEditingId(null);
      setName('');
      setPermissions(EMPTY_ROLE_PERMISSIONS);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  }

  async function applyPatches(
    patches: readonly { id: string; rankOrder: number }[],
  ): Promise<void> {
    for (const patch of patches) {
      const row = roles.find((r) => r.id === patch.id);
      if (!row) continue;
      await saveDynamicRole({
        organizationId: orgId,
        id: row.id,
        name: row.name,
        permissions: row.permissions,
        rankOrder: patch.rankOrder,
      });
    }
  }

  async function moveRole(roleId: string, direction: -1 | 1) {
    const plan = planAdjacentRankMove(roles, roleId, direction);
    if (plan.kind === 'noop') return;
    setError('');
    setSuccess('');
    try {
      await applyPatches(plan.patches);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '순서 변경에 실패했습니다.');
    }
  }

  async function removeRole(roleRow: RoleRow) {
    if (roleRow.is_system) return;
    const assigneeCount = members.filter((m) => m.organization_role_id === roleRow.id).length;
    if (assigneeCount > 0) {
      const ok = await confirmAction({
        title: translate('ep.roles.deleteTitle'),
        message: translate('ep.roles.deleteWithAssignees', { count: assigneeCount }),
        isDestructive: true,
      });
      if (!ok) return;
    }
    if (roleRow.permissions?.['roles:assign'] === true) {
      const otherAssignRoles = roles.filter(
        (r) => r.id !== roleRow.id && r.permissions?.['roles:assign'] === true,
      );
      const otherHolders = members.filter(
        (m) =>
          isOmnipotentOrgRole(m.role) ||
          (m.organization_role_id &&
            otherAssignRoles.some((r) => r.id === m.organization_role_id)),
      ).length;
      if (otherHolders === 0) {
        const ok = await confirmAction({
          title: translate('ep.roles.deleteTitle'),
          message: translate('ep.roles.deleteLastAssignWarn'),
          isDestructive: true,
        });
        if (!ok) return;
      }
    }
    try {
      await deleteDynamicRole(roleRow.id, orgId);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '삭제에 실패했습니다.');
    }
  }

  function canMove(roleId: string, direction: -1 | 1): boolean {
    return planAdjacentRankMove(roles, roleId, direction).kind === 'patches';
  }

  if (!canManage) return <AccessDeniedBanner />;

  return (
    <WorkPageFrame width="hub">
      <PageHeader
        icon={<Shield className="h-5 w-5" />}
        title={translate('ep.roles.pageTitle')}
        description={translate('ep.roles.pageSubtitle')}
        actions={
          pageTab === 'ranks' ? (
            <Button type="button" variant="primary" size="sm" onClick={openCreate}>
              + 새 직급 만들기
            </Button>
          ) : null
        }
      />

      <div className="mt-3" data-testid="roles-positions-tabs">
        <SegmentedControl
          value={pageTab}
          onChange={(v) => setPageTab(v as 'ranks' | 'positions')}
          activeClassName="bg-slate-800 text-white shadow-none"
          options={[
            { value: 'ranks', label: translate('ep.roles.tabRanks') },
            { value: 'positions', label: translate('ep.roles.tabPositions') },
          ]}
        />
      </div>

      {pageTab === 'positions' ? (
        <div className="mt-4">
          <OrganizationPositionTitlesPanel organizationId={orgId} />
        </div>
      ) : (
        <>
      {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}
      {success ? (
        <p className="mt-3 text-sm text-emerald-700" role="status">
          {success}
        </p>
      ) : null}

      {sortedRoles.length === 0 ? (
        <div
          className="mt-4 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center"
          data-testid="roles-empty"
        >
          <p className="text-sm font-semibold text-slate-800">
            {translate('ep.roles.emptyTitle')}
          </p>
          <p className="mt-1 text-xs text-slate-500">{translate('ep.roles.emptyBody')}</p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Button type="button" size="sm" onClick={openCreate} data-testid="roles-empty-create">
              + 새 직급 만들기
            </Button>
          </div>
        </div>
      ) : null}

      <ul className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white" data-testid="roles-rank-list">
        {sortedRoles.map((roleRow) => {
          const assigneeCount = members.filter(
            (member) => member.organization_role_id === roleRow.id,
          ).length;
          const isPeer = peerIds.has(roleRow.id);
          return (
            <li
              key={roleRow.id}
              className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2 sm:flex-nowrap"
            >
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <span className="inline-flex min-w-[2.25rem] shrink-0 justify-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-600">
                  {roleRow.rank_order ?? '—'}
                </span>
                {isPeer ? (
                  <span
                    className="shrink-0 rounded-md bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800"
                    data-testid="roles-peer-badge"
                  >
                    {translate('ep.roles.peerRankBadge')}
                  </span>
                ) : null}
                <span className="truncate text-sm font-semibold text-slate-900">{roleRow.name}</span>
                <span className="shrink-0 text-xs text-slate-500">
                  {translate('ep.roles.assigneeCount', { count: assigneeCount })}
                </span>
              </div>
              <div className="ml-auto flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={translate('ep.roles.moveUp')}
                  disabled={!canMove(roleRow.id, -1)}
                  onClick={() => void moveRole(roleRow.id, -1)}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={translate('ep.roles.moveDown')}
                  disabled={!canMove(roleRow.id, 1)}
                  onClick={() => void moveRole(roleRow.id, 1)}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={() => openEdit(roleRow)}>
                  수정
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-rose-600"
                  disabled={roleRow.is_system}
                  onClick={() => void removeRole(roleRow)}
                >
                  삭제
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <Modal
        isOpen={open}
        onClose={() => setOpen(false)}
        title={editingId ? '직급 수정' : '새 직급'}
        maxWidth="lg"
        intent="form"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
              닫기
            </Button>
            <Button type="button" variant="primary" isLoading={saving} onClick={() => void saveRole()}>
              저장
            </Button>
          </div>
        }
      >
        <FormField label="직급명">
          <Input value={name} onChange={(event) => setName(event.target.value)} />
        </FormField>
        <FormField
          label="표시 순서"
          className="mt-3"
          hint={translate('ep.roles.rankOrderHint')}
        >
          <Input
            type="number"
            value={String(rankOrder)}
            onChange={(event) => setRankOrder(Number(event.target.value) || 0)}
            data-testid="role-rank-order-input"
          />
        </FormField>
        <div className="mt-4">
          <RolePermissionMatrix
            value={permissions}
            onChange={setPermissions}
            activeCapabilityIds={scopedCapIds}
          />
        </div>
      </Modal>
        </>
      )}
    </WorkPageFrame>
  );
}
