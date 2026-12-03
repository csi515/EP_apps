import React, { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { StorageService } from '@/services/storage';
import {
  deleteDynamicRole,
  listDynamicRoles,
  listRoleMembers,
  saveDynamicRole,
  type DynamicMemberRow,
  type DynamicRoleRow,
} from '@/core/organizations/services/dynamicRoleService';
import { seedMissingRecommendedRanks } from '@/core/organizations/services/epRoleSeed';
import {
  RANK_VS_POSITION_GUIDE_KO,
} from '@/core/organizations/poscoOrgTitleRecommendations';
import { memberDisplayLabel } from '@/core/organizations/orgChartPrimitives';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { useAuthorization } from '@/hooks/useAuthorization';
import {
  buildAccessMemberFromActiveUser,
  canManageRoles,
  EMPTY_ROLE_PERMISSIONS,
  normalizeRolePermissions,
  type RolePermissionMap,
} from '@/domain/permissions';
import {
  ORG_ADMIN_ACCESS,
  ORG_ADMIN_MEMBERS,
  ORG_ADMIN_ORGANIZATION,
} from '@/pages/workspace/staffAccess/staffAccessNav';
import { isOmnipotentOrgRole } from '@/core/auth/permissionsRole';
import {
  getPermissionDictionaryGroups,
  listEnabledPermissionLabels,
} from '@/domain/permissionCatalog';
import { resolveActiveCapabilityIds } from '@/domain/permissionVisibility';
import { RolePermissionMatrix } from './RolePermissionMatrix';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { FormField } from '@/shared/components/ui/FormField';

type RoleRow = DynamicRoleRow;
type MemberRow = DynamicMemberRow;

function sortRolesByRankOrder(rows: readonly RoleRow[]): RoleRow[] {
  return [...rows].sort((a, b) => {
    const ao = a.rank_order ?? Number.MAX_SAFE_INTEGER;
    const bo = b.rank_order ?? Number.MAX_SAFE_INTEGER;
    if (ao !== bo) return ao - bo;
    return a.name.localeCompare(b.name, 'ko');
  });
}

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
  const [seeding, setSeeding] = useState(false);
  const [dictOpen, setDictOpen] = useState(false);

  const activeUser = StorageService.getActiveUser();
  const accessMember = {
    ...buildAccessMemberFromActiveUser(activeUser),
    role: activeUser?.role ?? role,
  };
  const canManage = canManageRoles(accessMember);
  const scopedCapIds = useMemo(
    () => resolveActiveCapabilityIds(activeCapabilities, hiddenCapabilities),
    [activeCapabilities, hiddenCapabilities]
  );
  const dictionary = getPermissionDictionaryGroups(scopedCapIds);
  const sortedRoles = useMemo(() => sortRolesByRankOrder(roles), [roles]);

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

  async function moveRole(roleId: string, direction: -1 | 1) {
    const ordered = sortRolesByRankOrder(roles);
    const index = ordered.findIndex((r) => r.id === roleId);
    const swapWith = ordered[index + direction];
    if (index < 0 || !swapWith) return;
    const a = ordered[index]!;
    const orderA = a.rank_order ?? (index + 1) * 100;
    const orderB = swapWith.rank_order ?? (index + direction + 1) * 100;
    setError('');
    try {
      await saveDynamicRole({
        organizationId: orgId,
        id: a.id,
        name: a.name,
        permissions: a.permissions,
        rankOrder: orderB,
      });
      await saveDynamicRole({
        organizationId: orgId,
        id: swapWith.id,
        name: swapWith.name,
        permissions: swapWith.permissions,
        rankOrder: orderA,
      });
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '순서 변경에 실패했습니다.');
    }
  }

  async function seedRecommended() {
    if (!orgId) return;
    setSeeding(true);
    setError('');
    setSuccess('');
    try {
      const result = await seedMissingRecommendedRanks(orgId);
      await reload();
      if (result.seeded === 0) {
        setSuccess('추가할 추천 직급이 없습니다. 이미 모두 등록되어 있습니다.');
      } else {
        setSuccess(`추천 직급 ${result.seeded}개를 추가했습니다.`);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '추천 직급 추가에 실패했습니다.');
    } finally {
      setSeeding(false);
    }
  }

  async function removeRole(roleRow: RoleRow) {
    if (roleRow.is_system) return;
    const assigneeCount = members.filter((m) => m.organization_role_id === roleRow.id).length;
    if (assigneeCount > 0) {
      const ok = window.confirm(
        `이 직급에 배정된 직원이 ${assigneeCount}명 있습니다. 삭제하면 해당 직원의 직급이 해제됩니다. 계속할까요?`
      );
      if (!ok) return;
    }
    if (roleRow.permissions?.['roles:assign'] === true) {
      const otherAssignRoles = roles.filter(
        (r) => r.id !== roleRow.id && r.permissions?.['roles:assign'] === true
      );
      const otherHolders = members.filter(
        (m) =>
          isOmnipotentOrgRole(m.role) ||
          (m.organization_role_id &&
            otherAssignRoles.some((r) => r.id === m.organization_role_id))
      ).length;
      if (otherHolders === 0) {
        const ok = window.confirm(
          '조직에 직급 부여(roles:assign) 권한을 가진 계정이 더 이상 없을 수 있습니다. 계속할까요?'
        );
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

  if (!canManage) return <AccessDeniedBanner />;

  return (
    <WorkPageFrame width="hub">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-3xl">
          <h1 className="text-xl font-black">직급 및 권한 관리</h1>
          <p className="mt-1 text-sm text-slate-500">
            직급 템플릿(이름·순서·권한 매트릭스)을 설정한 뒤,{' '}
            <Link to={ORG_ADMIN_MEMBERS} className="font-semibold text-indigo-700 underline">
              임직원
            </Link>
            ·
            <Link to={ORG_ADMIN_ORGANIZATION} className="font-semibold text-indigo-700 underline">
              조직도
            </Link>
            에서 사람에게 직급을 배정합니다. 앱·담당 일괄 배정은{' '}
            <Link to={ORG_ADMIN_ACCESS} className="font-semibold text-indigo-700 underline">
              앱·담당
            </Link>
            에서 합니다.
          </p>
          <p className="mt-2 text-xs leading-relaxed text-slate-500" data-testid="rank-vs-position-guide">
            {RANK_VS_POSITION_GUIDE_KO}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            isLoading={seeding}
            onClick={() => void seedRecommended()}
            data-testid="roles-seed-recommended"
          >
            추천 직급 추가
          </Button>
          <Button type="button" variant="primary" size="sm" onClick={openCreate}>
            + 새 직급 만들기
          </Button>
        </div>
      </header>

      {error ? <p className="mt-3 text-sm text-rose-600">{error}</p> : null}
      {success ? (
        <p className="mt-3 text-sm text-emerald-700" role="status">
          {success}
        </p>
      ) : null}

      <section
        className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/80 p-4"
        data-testid="permission-dictionary"
      >
        <button
          type="button"
          className="flex w-full items-center justify-between text-left"
          onClick={() => setDictOpen((v) => !v)}
        >
          <div>
            <h2 className="text-base font-bold text-slate-900">위임 가능 권한 사전</h2>
            <p className="text-xs text-slate-500">
              조직에서 직급에 부여할 수 있는 권한 종류와 설명입니다.
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600">
            {dictOpen ? '접기' : '펼치기'}
          </span>
        </button>
        {dictOpen ? (
          <div className="mt-4 space-y-4">
            {dictionary.map((group) => (
              <div key={group.title}>
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  {group.title}
                </p>
                <ul className="mt-2 space-y-2">
                  {group.items.map((item) => (
                    <li
                      key={item.key}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-2"
                    >
                      <p className="text-sm font-semibold text-slate-900">{item.label}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{item.description}</p>
                      <p className="mt-1 font-mono text-[10px] text-slate-400">{item.key}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : null}
      </section>

      <ul className="mt-4 space-y-3" data-testid="roles-rank-list">
        {sortedRoles.map((roleRow, index) => {
          const assignees = members.filter(
            (member) => member.organization_role_id === roleRow.id
          );
          const enabled = listEnabledPermissionLabels(roleRow.permissions, scopedCapIds);
          return (
            <li key={roleRow.id} className="rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900">
                    <span className="mr-2 inline-flex min-w-[2rem] justify-center rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-slate-600">
                      {roleRow.rank_order ?? '—'}
                    </span>
                    {roleRow.name}
                  </p>
                  <p className="text-xs text-slate-500">배정 {assignees.length}명</p>
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="위로"
                    disabled={index === 0}
                    onClick={() => void moveRole(roleRow.id, -1)}
                  >
                    <ArrowUp className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="아래로"
                    disabled={index >= sortedRoles.length - 1}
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
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {enabled.length === 0 ? (
                  <span className="text-xs text-slate-400">활성 권한 없음</span>
                ) : (
                  enabled.map((item) => (
                    <span
                      key={item.key}
                      title={item.key}
                      className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800"
                    >
                      {item.label}
                    </span>
                  ))
                )}
              </div>
              {assignees.length > 0 ? (
                <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2">
                  <p className="text-[11px] font-bold text-slate-600">배정된 직원</p>
                  <ul className="mt-1 flex flex-wrap gap-2">
                    {assignees.map((member) => (
                      <li
                        key={member.id}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                      >
                        {memberDisplayLabel(member)}
                        {member.role === 'owner' ? ' (대표이사)' : ''}
                        {member.role === 'admin' ? ' (관리자)' : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-400">이 직급에 배정된 직원이 없습니다.</p>
              )}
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
          hint="숫자가 작을수록 목록 위에 표시됩니다."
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
    </WorkPageFrame>
  );
}
