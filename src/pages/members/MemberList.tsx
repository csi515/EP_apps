import React, { useEffect, useMemo, useState } from 'react';
import { Card } from '@/shared/components/ui/Card';
import { useSearchParams } from 'react-router-dom';
import { useTranslate } from '@refinedev/core';
import {
  Users,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
  UserPlus,
  Download,
} from 'lucide-react';
import { MemberListRowActions } from '@/pages/members/MemberListRowActions';
import { MemberAppAccessModal } from '@/pages/members/MemberAppAccessModal';
import {
  summarizeMemberEffectiveAccess,
  type AdminMemberDirectoryRow,
} from '@/core/organizations/services/orgMemberAdminService';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { useAuthorization } from '@/hooks/useAuthorization';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { SearchField } from '@/shared/components/ui/SearchField';
import { Button } from '@/shared/components/ui/Button';
import { Select } from '@/shared/components/ui/Select';
import { Badge } from '@/shared/components/ui/Badge';
import { Pagination } from '@/shared/components/ui/Pagination';
import { PageListSkeleton } from '@/shared/components/ui/Skeleton';
import {
  assignOrganizationRole,
  type DynamicMemberRow,
} from '@/core/organizations/services/dynamicRoleService';
import { memberDisplayLabel } from '@/core/organizations/orgChartPrimitives';
import {
  formatDepartmentBreadcrumb,
  formatMemberListPositionBadge,
  resolveDisplayPositionTitle,
  scopeTypeForPosition,
} from '@/core/organizations/orgUnitPositionEngine';
import {
  listOrganizationPositions,
  type OrganizationPositionRow,
} from '@/core/organizations/services/organizationPositionService';
import { listAuditLogs } from '@/core/audit';
import type { AuditLog } from '@/core/audit/types';
import { StorageService } from '@/services/storage';
import {
  assertCanAssignOrRevokeRole,
  buildAccessMemberFromActiveUser,
  canApproveMemberJoins,
  canManageRoles,
  filterAssignableRolesForCaller,
} from '@/domain/permissions';
import { isOmnipotentOrgRole, isOrgAdministratorRole } from '@/core/auth/permissionsRole';
import { isLastActiveAdmin } from '@/domain/memberAdminPrivilege';
import { formatSystemRoleLabel } from '@/core/organizations/systemRoleLabels';
import { MemberRoleAssignModal } from '@/pages/members/MemberRoleAssignModal';
import { MemberPositionModal } from '@/pages/members/MemberPositionModal';
import { MemberRoleRevokeConfirmModal } from '@/pages/members/MemberRoleRevokeConfirmModal';
import { MemberProvisionModal } from '@/pages/members/MemberProvisionModal';
import { MemberPasswordResetModal } from '@/pages/members/MemberPasswordResetModal';
import {
  buildCallerMemberAdminContext,
  canCallerAdminMember,
} from '@/pages/members/memberAdminTargetGate';
import { useOrgMembersDirectory } from '@/pages/members/useOrgMembersDirectory';
import { useOrganizationTree } from '@/pages/organization/useOrganizationTree';
import {
  type OrgRosterEmploymentFilter,
  type OrgRosterRow,
} from '@/pages/organization/orgRosterEngine';
import { exportOrgRosterXlsx } from '@/pages/organization/exportOrgRosterXlsx';
import { confirmAction, showToast } from '@/shared/feedback/uiFeedback';

function toMemberExportRows(members: readonly AdminMemberDirectoryRow[]): OrgRosterRow[] {
  return members.map((member) => ({
    memberId: member.id,
    loginId: (member.login_id ?? '').trim(),
    name: memberDisplayLabel(member),
    email: (member.email ?? '').trim(),
    phone: (member.phone ?? '').trim(),
    roleId: member.organization_role_id ?? null,
    roleName: member.roleName ?? '',
    positionTitle: (member.department_position_title ?? '').trim(),
    placementRoleId: null,
    departmentId: member.department_id ?? null,
    departmentName: member.department_name ?? '',
    isActive: member.is_active !== false,
    joinedAt: member.joined_at ?? null,
  }));
}

function formatAuditAction(action: string): string {
  if (action === 'ROLE_ASSIGNED') return '직급 부여';
  if (action === 'ROLE_REVOKED') return '권한 회수';
  return action;
}

function countRolesAssignHolders(
  members: readonly { organization_role_id?: string | null; role?: string | null }[],
  roles: readonly { id: string; permissions?: Record<string, boolean> | null }[]
): number {
  const assignRoleIds = new Set(
    roles.filter((r) => r.permissions?.['roles:assign'] === true).map((r) => r.id)
  );
  return members.filter((m) => {
    if (isOmnipotentOrgRole(m.role)) return true;
    return Boolean(m.organization_role_id && assignRoleIds.has(m.organization_role_id));
  }).length;
}

export function MemberList(): React.JSX.Element {
  const translate = useTranslate();
  const { currentOrganization } = useOrganization();
  const { role: callerRole } = useAuthorization();
  const orgId = currentOrganization?.id ?? '';

  const activeUser = StorageService.getActiveUser();
  const accessMember = {
    ...buildAccessMemberFromActiveUser(activeUser),
    role: activeUser?.role ?? callerRole,
  };
  const canManage = canManageRoles(accessMember);
  /** 발급·비밀번호 재설정은 서버 core.caller_can_manage_members(members:manage) 기준 */
  const canManageMembers = canApproveMemberJoins(accessMember);
  const canProvision = canManageMembers;
  /** 059: 직급 변경 이력 열람 = 관리자(admin) 또는 직급 부여 권한 보유자 (owner 자동 허용 없음) */
  const canViewRoleAudit = isOmnipotentOrgRole(callerRole) || canManage;

  const { members, setMembers, roles, loading, error, setError, reload } = useOrgMembersDirectory({
    orgId,
    enabled: Boolean(orgId),
  });
  const tree = useOrganizationTree(orgId || null);
  /** 059 잠금 방지: 활성 관리자(admin) 수 — 마지막 관리자는 강등·비활성·삭제 불가(서버 트리거·RPC와 동일) */
  const activeAdminCount = useMemo(
    () => members.filter((m) => isOrgAdministratorRole(m.role) && m.is_active !== false).length,
    [members],
  );
  const callerAdminContext = useMemo(
    () =>
      buildCallerMemberAdminContext({
        role: accessMember.role,
        featurePermissions: activeUser?.feature_permissions ?? null,
        sessionRolePermissions: accessMember.customRole?.permissions as
          | Record<string, unknown>
          | null
          | undefined,
        selfRow: members.find((m) => m.user_id === activeUser?.id) ?? null,
        roles,
      }),
    [accessMember.role, accessMember.customRole, activeUser?.feature_permissions, activeUser?.id, members, roles],
  );
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const [employment, setEmployment] = useState<OrgRosterEmploymentFilter>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [exporting, setExporting] = useState(false);
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  /** 직급 부여 성공 후 앱 배정 CTA용 */
  const [roleAssignSuccessMemberId, setRoleAssignSuccessMemberId] = useState<string | null>(null);
  const [roleAuditLogs, setRoleAuditLogs] = useState<AuditLog[]>([]);

  const [assignTarget, setAssignTarget] = useState<DynamicMemberRow | null>(null);
  const [positionTarget, setPositionTarget] = useState<DynamicMemberRow | null>(null);
  const [positionMasters, setPositionMasters] = useState<OrganizationPositionRow[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<DynamicMemberRow | null>(null);
  const [passwordResetTarget, setPasswordResetTarget] = useState<DynamicMemberRow | null>(null);
  const [appAccessTarget, setAppAccessTarget] = useState<AdminMemberDirectoryRow | null>(null);
  /** 행 액션 ⋯ 메뉴 — 한 행만 열림 */
  const [actionsMenuMemberId, setActionsMenuMemberId] = useState<string | null>(null);

  useEffect(() => {
    if (!orgId) {
      setPositionMasters([]);
      return;
    }
    void listOrganizationPositions(orgId)
      .then(setPositionMasters)
      .catch(() => setPositionMasters([]));
  }, [orgId]);

  /** `/members?appAccess=` 또는 레거시 access 리다이렉트 딥링크 */
  useEffect(() => {
    const id = searchParams.get('appAccess')?.trim();
    if (!id || members.length === 0) return;
    const found = members.find((m) => m.id === id);
    if (found) setAppAccessTarget(found);
    const next = new URLSearchParams(searchParams);
    next.delete('appAccess');
    setSearchParams(next, { replace: true });
  }, [members, searchParams, setSearchParams]);

  useEffect(() => {
    if (!orgId || !canViewRoleAudit) {
      setRoleAuditLogs([]);
      return;
    }
    void listAuditLogs({
      organizationId: orgId,
      entityType: 'permissions',
      limit: 20,
    })
      .then((logs) =>
        setRoleAuditLogs(
          logs.filter(
            (log) =>
              log.action === 'ROLE_ASSIGNED' ||
              log.action === 'ROLE_REVOKED' ||
              log.action === 'role_changed' ||
              log.action === 'granted' ||
              log.action === 'revoked'
          )
        )
      )
      .catch(() => setRoleAuditLogs([]));
  }, [orgId, canViewRoleAudit, members.length]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter((m) => {
      if (employment === 'active' && m.is_active === false) return false;
      if (employment === 'inactive' && m.is_active !== false) return false;
      if (!q) return true;
      const roleName = roles.find((r) => r.id === m.organization_role_id)?.name.toLowerCase() ?? '';
      return (
        m.user_id.toLowerCase().includes(q) ||
        m.email?.toLowerCase().includes(q) ||
        m.login_id?.toLowerCase().includes(q) ||
        m.name?.toLowerCase().includes(q) ||
        m.department_name?.toLowerCase().includes(q) ||
        roleName.includes(q)
      );
    });
  }, [members, roles, search, employment]);

  const pagedMembers = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredMembers.slice(start, start + pageSize);
  }, [filteredMembers, page, pageSize]);

  useEffect(() => {
    setPage(1);
  }, [search, employment]);

  useEffect(() => {
    const maxPage = Math.max(1, Math.ceil(filteredMembers.length / pageSize) || 1);
    if (page > maxPage) setPage(maxPage);
  }, [filteredMembers.length, pageSize, page]);

  async function handleExportExcel() {
    if (!orgId) return;
    if (filteredMembers.length === 0) {
      showToast(translate('ep.members.exportEmpty'), 'info');
      return;
    }
    setExporting(true);
    try {
      await exportOrgRosterXlsx({
        organizationId: orgId,
        rows: toMemberExportRows(filteredMembers),
      });
      showToast(translate('ep.members.exportDone'), 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : translate('ep.members.exportEmpty'), 'error');
    } finally {
      setExporting(false);
    }
  }

  const assignableRoles = useMemo(() => {
    if (!assignTarget) return roles;
    return filterAssignableRolesForCaller(accessMember, assignTarget, roles);
  }, [accessMember, assignTarget, roles]);

  async function handleAssignRole() {
    if (!assignTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      const nextPerms = selectedRoleId
        ? roles.find((r) => r.id === selectedRoleId)?.permissions ?? null
        : null;
      assertCanAssignOrRevokeRole(accessMember, assignTarget, nextPerms);
      await assignOrganizationRole(assignTarget.id, selectedRoleId || null, '직급 변경');
      setRoleAssignSuccessMemberId(assignTarget.id);
      setSuccessMessage(`${memberDisplayLabel(assignTarget)} 님에게 직급이 부여되었습니다.`);
      setAssignTarget(null);
      setSelectedRoleId('');
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '직급 부여 처리에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevokeRole() {
    if (!revokeTarget) return;
    setSubmitting(true);
    setError(null);
    try {
      assertCanAssignOrRevokeRole(accessMember, revokeTarget, null);
      const revokeRole = roles.find((r) => r.id === revokeTarget.organization_role_id);
      if (revokeRole?.permissions?.['roles:assign'] === true) {
        const holders = countRolesAssignHolders(members, roles);
        if (holders <= 1) {
          const ok = await confirmAction({
            title: translate('ep.members.action.revoke'),
            message: translate('ep.roles.lastAssignHolderWarn'),
            isDestructive: true,
          });
          if (!ok) {
            setSubmitting(false);
            return;
          }
        }
      }
      await assignOrganizationRole(revokeTarget.id, null, '권한 회수 (기본 사원으로 강등)');
      setSuccessMessage(`${memberDisplayLabel(revokeTarget)} 님의 권한이 회수되었습니다.`);
      setRevokeTarget(null);
      await reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '권한 회수 처리에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAssignPosition(positionTitle: string) {
    if (!positionTarget?.department_id) return;
    setSubmitting(true);
    setError(null);
    try {
      const scope = scopeTypeForPosition(positionTitle, positionMasters);
      await tree.assignScope({
        departmentId: positionTarget.department_id,
        memberId: positionTarget.id,
        scopeType: scope,
        positionTitle,
      });
      setSuccessMessage(translate('ep.members.positionModal.saved'));
      setPositionTarget(null);
      await reload();
      await tree.reload();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : translate('ep.positions.saveFailed'));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <WorkPageFrame width="hub" data-testid="member-list-page" progressActive={loading}>
      <PageHeader
        icon={<Users className="h-5 w-5" />}
        title={translate('ep.members.title')}
        description={translate('ep.members.subtitle')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canProvision ? (
              <Button
                type="button"
                onClick={() => setProvisionOpen(true)}
                data-testid="member-provision-open"
              >
                <UserPlus className="mr-1.5 h-4 w-4" />
                {translate('ep.members.emptyCtaProvision')}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleExportExcel()}
              disabled={exporting || loading}
              data-testid="member-export-excel"
            >
              <Download className="mr-1.5 h-4 w-4" />
              {translate('ep.members.exportExcel')}
            </Button>
            <Button type="button" variant="outline" onClick={() => void reload()} disabled={loading}>
              <RefreshCw className={`mr-1.5 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              {translate('ep.members.refresh')}
            </Button>
          </div>
        }
      />
      <p className="mt-1 text-[11px] text-slate-500">{translate('ep.members.adminAppHint')}</p>
      <details className="mt-2 rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-600">
        <summary className="min-h-11 cursor-pointer list-none font-semibold text-slate-700 marker:content-none">
          자세히 보기 · 직급·시스템 권한·앱·담당
        </summary>
        <p className="mt-2 leading-relaxed">{translate('ep.members.helpDetails')}</p>
      </details>
      <p className="mt-2 text-xs font-semibold text-slate-600">
        {translate('ep.members.count', { count: members.length })}
      </p>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          {error}
          <Button variant="ghost" size="sm" className="ml-2" onClick={() => setError(null)}>
            ×
          </Button>
        </div>
      ) : null}

      {successMessage ? (
        <div
          role="status"
          className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          <span>{successMessage}</span>
          {roleAssignSuccessMemberId ? (
            <Button
              type="button"
              variant="link" size="inline" className="ml-3 min-h-11"
              onClick={() => {
                const found = members.find((m) => m.id === roleAssignSuccessMemberId);
                if (found) setAppAccessTarget(found);
              }}
            >
              {translate('ep.members.roleAssign.appsCta')}
            </Button>
          ) : null}
          <Button
            variant="ghost"
            size="sm"
            className="ml-2"
            onClick={() => {
              setSuccessMessage(null);
              setRoleAssignSuccessMemberId(null);
            }}
          >
            ×
          </Button>
        </div>
      ) : null}

      <div className="mt-4 space-y-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
                <div className="min-w-0 flex-1">
                  <SearchField
                    value={search}
                    onChange={setSearch}
                    placeholder={translate('ep.members.searchPlaceholder')}
                  />
                </div>
                <label className="flex min-h-11 flex-col gap-1 text-xs font-semibold text-slate-600">
                  {translate('ep.members.statusFilter')}
                  <Select
                    fullWidth={false}
                    value={employment}
                    onChange={(e) => setEmployment(e.target.value as OrgRosterEmploymentFilter)}
                    data-testid="member-status-filter"
                  >
                    <option value="all">{translate('ep.members.statusAll')}</option>
                    <option value="active">{translate('ep.members.statusActive')}</option>
                    <option value="inactive">{translate('ep.members.statusInactive')}</option>
                  </Select>
                </label>
              </div>
              {loading && members.length === 0 ? (
                <PageListSkeleton rows={5} message={translate('ep.members.refresh')} />
              ) : (
                <Card>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
                        <tr>
                          <th className="px-4 py-3">{translate('ep.members.col.employee')}</th>
                          <th className="px-4 py-3">{translate('ep.members.col.department')}</th>
                          <th className="px-4 py-3">{translate('ep.members.col.assignedRole')}</th>
                          <th className="px-4 py-3">{translate('ep.members.col.appAccess')}</th>
                          <th className="px-4 py-3">{translate('ep.members.col.status')}</th>
                          <th className="w-[9.5rem] min-w-[9.5rem] px-3 py-3 text-right">
                            {translate('ep.members.col.actions')}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredMembers.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-4 py-12 text-center">
                              <p className="text-sm font-semibold text-slate-700">
                                {translate('ep.members.emptyTitle')}
                              </p>
                              <p className="mt-1 text-xs text-slate-500">
                                {translate('ep.members.emptyBody')}
                              </p>
                              {canProvision ? (
                                <Button
                                  type="button"
                                  className="mt-4"
                                  onClick={() => setProvisionOpen(true)}
                                >
                                  {translate('ep.members.emptyCtaProvision')}
                                </Button>
                              ) : null}
                            </td>
                          </tr>
                        ) : (
                          pagedMembers.map((member) => {
                            /** 059: owner 행도 일반 멤버 — 관리자(admin)는 관리, 위임자는 staff·본인 권한 이내 대상만 (서버 057 규칙 11) */
                            const lastAdmin = isLastActiveAdmin(
                              { role: member.role, isActive: member.is_active },
                              activeAdminCount,
                            );
                            const canAdminTarget = canCallerAdminMember(
                              callerAdminContext,
                              member,
                              roles,
                            );
                            return (
                              <tr key={member.id} className="transition-colors hover:bg-slate-50/60">
                                <td className="px-4 py-3">
                                  <div className="text-left">
                                    <p className="font-bold text-slate-900">{memberDisplayLabel(member)}</p>
                                    <p className="font-mono text-[11px] text-slate-500">
                                      {member.login_id || member.email || member.user_id.slice(0, 13)}
                                    </p>
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-xs font-semibold text-slate-700">
                                  {(() => {
                                    const pathLabel = formatDepartmentBreadcrumb(
                                      member.department_id,
                                      tree.nodes,
                                    );
                                    if (!pathLabel) {
                                      return (
                                        <span className="text-slate-400">
                                          {translate('ep.members.deptUnplaced')}
                                        </span>
                                      );
                                    }
                                    return <span>{pathLabel}</span>;
                                  })()}
                                  {(() => {
                                    const badge = formatMemberListPositionBadge(
                                      resolveDisplayPositionTitle({
                                        unitKind: member.department_unit_kind,
                                        scopeType: member.department_scope_type,
                                        positionTitle: member.department_position_title,
                                      }),
                                    );
                                    return badge ? (
                                      <span className="mt-0.5 block text-[10px] font-bold text-indigo-600">
                                        {badge}
                                      </span>
                                    ) : null;
                                  })()}
                                </td>
                                <td className="px-4 py-3">
                                  {member.roleName ? (
                                    <Badge variant="brand" pill icon={<ShieldCheck className="h-3 w-3" />}>
                                      {member.roleName}
                                    </Badge>
                                  ) : (
                                    <span className="text-xs text-slate-400">
                                      {translate('ep.members.rankUnassigned')}
                                    </span>
                                  )}
                                  <p className="mt-0.5 text-[10px] text-slate-500">
                                    {formatSystemRoleLabel(member.role)}
                                  </p>
                                  {lastAdmin ? (
                                    <span
                                      className="mt-0.5 block text-[10px] font-bold text-amber-700"
                                      data-testid="member-last-admin-badge"
                                      title="조직의 마지막 관리자는 강등·비활성·삭제할 수 없습니다. 다른 관리자를 먼저 지정하세요."
                                    >
                                      마지막 관리자
                                    </span>
                                  ) : null}
                                </td>
                                <td className="px-4 py-3">
                                  {isOmnipotentOrgRole(member.role) ? (
                                    <span className="text-xs font-bold text-slate-700">
                                      {translate('ep.members.appAccessAdmin')}
                                    </span>
                                  ) : (
                                    <span className="text-xs font-semibold text-slate-700">
                                      {translate('ep.members.appAccessCount', {
                                        n: member.appSummary.granted,
                                        total: member.appSummary.total,
                                      })}
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3">
                                  {member.is_active !== false ? (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
                                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                      활성
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400">
                                      <span className="h-1.5 w-1.5 rounded-full bg-slate-300" />
                                      비활성
                                    </span>
                                  )}
                                </td>
                                <td className="w-12 min-w-12 px-2 py-3 text-right">
                                  {canManage || canManageMembers ? (
                                  <>
                                    {!canAdminTarget ? (
                                      <span
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-slate-400"
                                        data-testid="member-row-protected"
                                        title="관리자·팀장·대표 등 일반 직원이 아닌 임직원은 관리자(admin)만 관리할 수 있습니다."
                                      >
                                        <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                                        보호
                                      </span>
                                    ) : (
                                      <MemberListRowActions
                                        member={member}
                                        canManage={canManage}
                                        canManageMembers={canManageMembers}
                                        menuOpen={actionsMenuMemberId === member.id}
                                        onToggleMenu={() =>
                                          setActionsMenuMemberId((prev) =>
                                            prev === member.id ? null : member.id,
                                          )
                                        }
                                        onCloseMenu={() => setActionsMenuMemberId(null)}
                                        onAssign={() => {
                                          setActionsMenuMemberId(null);
                                          setAssignTarget(member);
                                          setSelectedRoleId(member.organization_role_id ?? '');
                                        }}
                                        onSetPosition={() => {
                                          setActionsMenuMemberId(null);
                                          setPositionTarget(member);
                                        }}
                                        onOpenAppAccess={() => {
                                          setAppAccessTarget(member);
                                        }}
                                        onPasswordReset={() => setPasswordResetTarget(member)}
                                        onRevoke={() => setRevokeTarget(member)}
                                        assignLabel={
                                          member.organization_role_id
                                            ? translate('ep.members.action.changeRole')
                                            : translate('ep.members.action.assignRole')
                                        }
                                        positionLabel={
                                          member.department_position_title
                                            ? translate('ep.members.action.changePosition')
                                            : translate('ep.members.action.setPosition')
                                        }
                                        appPermLabel={translate('ep.members.action.appPerm')}
                                        revokeLabel={translate('ep.members.action.revoke')}
                                        passwordResetLabel={translate(
                                          'ep.members.action.passwordReset',
                                        )}
                                        moreActionsLabel={translate('ep.members.action.more')}
                                      />
                                    )}
                                  </>
                                  ) : (
                                    <span className="text-xs font-medium text-slate-400">조회 전용</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                  {filteredMembers.length > 0 ? (
                    <div className="border-t border-slate-100 px-3 py-2.5">
                      <Pagination
                        current={page}
                        pageSize={pageSize}
                        total={filteredMembers.length}
                        onPageChange={setPage}
                        onPageSizeChange={(size) => {
                          setPageSize(size);
                          setPage(1);
                        }}
                      />
                    </div>
                  ) : null}
                </Card>
              )}

              {canViewRoleAudit ? (
                <section
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                  data-testid="role-delegation-audit"
                >
                  <h2 className="text-base font-bold text-slate-900">최근 직급 부여·회수 이력</h2>
                  {roleAuditLogs.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-400">최근 이력이 없습니다.</p>
                  ) : (
                    <ul className="mt-3 divide-y divide-slate-100">
                      {roleAuditLogs.map((log) => {
                        const after = log.afterData ?? {};
                        const targetId =
                          typeof after.target_member_id === 'string'
                            ? after.target_member_id
                            : log.entityId;
                        const targetMember = members.find((m) => m.id === targetId);
                        const roleId =
                          typeof after.assigned_role_id === 'string' ? after.assigned_role_id : null;
                        const roleName = roleId
                          ? roles.find((r) => r.id === roleId)?.name
                          : null;
                        return (
                          <li key={log.id} className="py-2.5 text-sm">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="neutral" pill>
                                {formatAuditAction(log.action)}
                              </Badge>
                              <span className="font-semibold text-slate-900">
                                {targetMember ? memberDisplayLabel(targetMember) : '대상 미상'}
                              </span>
                              {roleName ? (
                                <span className="text-xs text-indigo-700">→ {roleName}</span>
                              ) : null}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {new Date(log.createdAt).toLocaleString('ko-KR')}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              ) : null}
      </div>

      <MemberProvisionModal
        open={provisionOpen}
        actor={callerAdminContext}
        organizationId={orgId}
        roles={roles}
        departments={tree.nodes}
        onClose={() => setProvisionOpen(false)}
        onProvisioned={() => {
          void reload();
        }}
      />

      <MemberRoleAssignModal
        member={assignTarget}
        roles={assignableRoles}
        selectedRoleId={selectedRoleId}
        submitting={submitting}
        onSelectedRoleIdChange={setSelectedRoleId}
        onClose={() => setAssignTarget(null)}
        onSubmit={() => void handleAssignRole()}
      />

      <MemberPositionModal
        member={positionTarget}
        positions={positionMasters}
        submitting={submitting}
        onClose={() => setPositionTarget(null)}
        onSubmit={(title) => void handleAssignPosition(title)}
      />

      <MemberRoleRevokeConfirmModal
        member={revokeTarget}
        submitting={submitting}
        onClose={() => setRevokeTarget(null)}
        onConfirm={() => void handleRevokeRole()}
      />

      <MemberPasswordResetModal
        member={passwordResetTarget}
        organizationId={orgId}
        onClose={() => setPasswordResetTarget(null)}
        onReset={() => {
          setSuccessMessage(
            passwordResetTarget
              ? `${memberDisplayLabel(passwordResetTarget)} 님의 임시 비밀번호가 설정되었습니다.`
              : '임시 비밀번호가 설정되었습니다.'
          );
        }}
      />

      <MemberAppAccessModal
        member={appAccessTarget}
        onClose={() => setAppAccessTarget(null)}
        onSaved={(updated) => {
          const role = updated.organization_role_id
            ? roles.find((r) => r.id === updated.organization_role_id)
            : undefined;
          setMembers((prev) =>
            prev.map((row) =>
              row.id === updated.id
                ? {
                    ...row,
                    ...updated,
                    roleName: role?.name ?? row.roleName,
                    appSummary: summarizeMemberEffectiveAccess(updated, role),
                  }
                : row,
            ),
          );
          setRoleAssignSuccessMemberId(null);
        }}
      />
    </WorkPageFrame>
  );
}
