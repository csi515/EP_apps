import React, { useEffect, useMemo, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useTranslate } from '@refinedev/core';
import { KeyRound, Network, Shield, Users, UsersRound } from 'lucide-react';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { PageListSkeleton } from '@/shared/components/ui/Skeleton';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { WorkAppShell } from '@/shared/components/layout/WorkAppShell';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { StorageService } from '@/services/storage';
import { canManageOrgStructure, canManageRoles } from '@/domain/permissions';
import {
  buildCompanyAppAccessInputFromStorageUser,
  listVisibleCompanyAppDutyAssignmentOptions,
} from '@/pages/workspace/companyAppAccess';
import type { PublishedCompanyAppId } from '@/pages/workspace/publishedCompanyApps';
import { useOrgMembersDirectory } from '@/pages/members/useOrgMembersDirectory';
import {
  summarizeMemberEffectiveAccess,
  type AdminMemberDirectoryRow,
} from '@/core/organizations/services/orgMemberAdminService';
import type { DynamicMemberRow, DynamicRoleRow } from '@/core/organizations/services/dynamicRoleService';
import { StaffAccessMyLauncherView } from './staffAccess/StaffAccessMyLauncherView';
import { StaffAccessAppHomeView } from './staffAccess/StaffAccessAppHomeView';
import { StaffAccessMemberSheet } from './staffAccess/StaffAccessMemberSheet';
import {
  ORG_ADMIN_ACCESS,
  ORG_ADMIN_MEMBERS,
  ORG_ADMIN_MY,
  ORG_ADMIN_ORGANIZATION,
  ORG_ADMIN_ROLES,
  buildStaffAccessPath,
  parseStaffAccessSearch,
  type OrgAdminAccessGrantMode,
} from './staffAccess/staffAccessNav';

export type StaffAccessOutletContext = {
  canManage: boolean;
  canStructure: boolean;
  accessInput: ReturnType<typeof buildCompanyAppAccessInputFromStorageUser>;
  members: AdminMemberDirectoryRow[];
  setMembers: React.Dispatch<React.SetStateAction<AdminMemberDirectoryRow[]>>;
  roles: ReturnType<typeof useOrgMembersDirectory>['roles'];
  loading: boolean;
  setError: (message: string | null) => void;
  reload: () => void | Promise<void>;
  nav: ReturnType<typeof parseStaffAccessSearch>;
  onDutiesPath: boolean;
  goNav: (next: {
    appId?: PublishedCompanyAppId | null;
    dutyKey?: string | null;
    memberId?: string | null;
    intent?: 'grant' | null;
    assign?: boolean;
    duties?: boolean;
    grantMode?: OrgAdminAccessGrantMode;
  }) => void;
};

function OrgAdminAppShell({
  canManage,
  canStructure,
  children,
}: {
  canManage: boolean;
  canStructure: boolean;
  children: ReactNode;
}) {
  const translate = useTranslate();
  return (
    <WorkAppShell
      title={translate('ep.orgAdmin.title')}
      items={[
        {
          to: ORG_ADMIN_MEMBERS,
          label: translate('ep.orgAdmin.navMembers'),
          icon: <Users className="h-4 w-4" />,
          visible: canManage || canStructure,
        },
        {
          to: ORG_ADMIN_ORGANIZATION,
          label: translate('ep.orgAdmin.navOrganization'),
          icon: <Network className="h-4 w-4" />,
          visible: canStructure,
        },
        {
          to: ORG_ADMIN_ROLES,
          label: translate('ep.orgAdmin.navRoles'),
          icon: <Shield className="h-4 w-4" />,
          visible: canManage,
        },
        {
          to: ORG_ADMIN_ACCESS,
          label: translate('ep.orgAdmin.navAccess'),
          icon: <UsersRound className="h-4 w-4" />,
          visible: canManage,
        },
      ]}
    >
      {children}
    </WorkAppShell>
  );
}

function useStaffAccessOutlet(): StaffAccessOutletContext {
  return useOutletContext<StaffAccessOutletContext>();
}

/** feature_permissions·organization_role_id 변경 후 실효 앱 요약 재계산 */
function mapMembersUpdated(
  prev: AdminMemberDirectoryRow[],
  updater: (rows: DynamicMemberRow[]) => DynamicMemberRow[],
  roles: DynamicRoleRow[]
): AdminMemberDirectoryRow[] {
  const roleById = new Map(roles.map((r) => [r.id, r]));
  return updater(prev).map((row) => {
    const role = row.organization_role_id
      ? roleById.get(row.organization_role_id)
      : undefined;
    return {
      ...row,
      roleName: role?.name ?? null,
      appSummary: summarizeMemberEffectiveAccess(row, role),
    };
  });
}

/** 조직 관리 index — 관리자→임직원, 그 외→내 권한 */
export const OrgAdminIndexRedirect: React.FC = () => {
  const activeUser = StorageService.getActiveUser();
  const canManage = canManageRoles(activeUser);
  const canStructure = canManageOrgStructure(activeUser);
  if (canManage || canStructure) {
    return <Navigate to={ORG_ADMIN_MEMBERS} replace />;
  }
  return <Navigate to={ORG_ADMIN_MY} replace />;
};

/** 조직 관리 셸 */
export const WorkspaceStaffAccessLayoutPage: React.FC = () => {
  const translate = useTranslate();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentOrganization } = useOrganization();
  const orgId = currentOrganization?.id ?? '';
  const activeUser = StorageService.getActiveUser();
  const canManage = canManageRoles(activeUser);
  const canStructure = canManageOrgStructure(activeUser);
  const nav = useMemo(() => parseStaffAccessSearch(location.search), [location.search]);
  const onAccessPath =
    location.pathname === ORG_ADMIN_ACCESS ||
    location.pathname.startsWith(`${ORG_ADMIN_ACCESS}/`);
  const onMyPath = location.pathname === ORG_ADMIN_MY;
  const onDutiesPath = onAccessPath && nav.grantMode === 'duties';
  const onManagePath = onAccessPath;

  const { members, setMembers, roles, loading, error, setError, reload } = useOrgMembersDirectory({
    orgId,
    enabled: canManage && onManagePath,
  });

  const sheetMember = useMemo(() => {
    if (!nav.memberId || !canManage || !onAccessPath) return null;
    return members.find((m) => m.id === nav.memberId) ?? null;
  }, [members, nav.memberId, canManage, onAccessPath]);

  const accessInput = useMemo(
    () => buildCompanyAppAccessInputFromStorageUser(activeUser),
    [activeUser],
  );

  const manageDeniedRedirect = onManagePath && !canManage ? ORG_ADMIN_MY : null;
  const membersDeniedRedirect =
    location.pathname.startsWith(ORG_ADMIN_MEMBERS) && !(canManage || canStructure)
      ? ORG_ADMIN_MY
      : null;
  const orgDeniedRedirect =
    location.pathname.startsWith(ORG_ADMIN_ORGANIZATION) && !canStructure
      ? ORG_ADMIN_MY
      : null;
  const rolesDeniedRedirect =
    location.pathname.startsWith(ORG_ADMIN_ROLES) && !canManage ? ORG_ADMIN_MY : null;

  function goNav(next: {
    appId?: PublishedCompanyAppId | null;
    dutyKey?: string | null;
    memberId?: string | null;
    intent?: 'grant' | null;
    assign?: boolean;
    duties?: boolean;
    grantMode?: OrgAdminAccessGrantMode;
  }) {
    const grantMode =
      next.grantMode ??
      (next.duties === true || next.assign === false
        ? 'duties'
        : next.assign === true
          ? 'apps'
          : nav.grantMode);
    navigate(
      buildStaffAccessPath({
        grantMode,
        appId:
          next.appId === undefined
            ? grantMode === 'apps'
              ? nav.appId
              : null
            : next.appId,
        dutyKey:
          next.dutyKey === undefined
            ? grantMode === 'duties'
              ? nav.dutyKey
              : null
            : next.dutyKey,
        memberId: next.memberId === undefined ? nav.memberId : next.memberId,
        intent: next.intent === undefined ? nav.intent : next.intent,
      }),
    );
  }

  useEffect(() => {
    if (!nav.memberId || loading || !canManage || !onManagePath) return;
    if (members.some((m) => m.id === nav.memberId)) return;
    goNav({ memberId: null });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav.memberId, members, loading, canManage, onManagePath]);

  function handleMemberUpdated(updated: DynamicMemberRow) {
    setMembers((prev) =>
      mapMembersUpdated(
        prev,
        (rows) =>
          rows.map((m) => (m.id === updated.id ? { ...m, ...updated } : m)),
        roles
      )
    );
  }

  if (manageDeniedRedirect) {
    return <Navigate to={manageDeniedRedirect} replace />;
  }
  if (membersDeniedRedirect) {
    return <Navigate to={membersDeniedRedirect} replace />;
  }
  if (orgDeniedRedirect) {
    return <Navigate to={orgDeniedRedirect} replace />;
  }
  if (rolesDeniedRedirect) {
    return <Navigate to={rolesDeniedRedirect} replace />;
  }

  const outletContext: StaffAccessOutletContext = {
    canManage,
    canStructure,
    accessInput,
    members,
    setMembers,
    roles,
    loading,
    setError,
    reload,
    nav,
    onDutiesPath,
    goNav,
  };

  const showAccessChrome = onAccessPath || onMyPath;

  return (
    <OrgAdminAppShell canManage={canManage} canStructure={canStructure}>
      {showAccessChrome ? (
        <WorkPageFrame
          width="hub"
          data-testid="workspace-org-admin"
          progressActive={canManage && onManagePath && loading}
        >
          <PageHeader
            icon={<KeyRound className="h-5 w-5" />}
            title={
              onMyPath
                ? translate('ep.staffAccess.navMine')
                : translate('ep.orgAdmin.navAccess')
            }
            description={
              onMyPath
                ? translate('ep.staffAccess.mode.mine')
                : onDutiesPath
                  ? translate('ep.staffAccess.duties.subtitle')
                  : translate('ep.staffAccess.assign.subtitle')
            }
          />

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

          <div className="mt-4">
            <Outlet context={outletContext} />
          </div>

          {onAccessPath ? (
            <StaffAccessMemberSheet
              key={
                sheetMember
                  ? `${sheetMember.id}-${onDutiesPath ? 'duties' : 'apps'}`
                  : 'closed'
              }
              member={sheetMember}
              roles={roles}
              selfUserId={activeUser?.id ?? null}
              initialTab={onDutiesPath ? 'duties' : 'apps'}
              onClose={() => goNav({ memberId: null })}
              onError={setError}
              onMemberUpdated={handleMemberUpdated}
            />
          ) : null}
        </WorkPageFrame>
      ) : (
        <>
          {error ? (
            <div
              role="alert"
              className="m-4 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            >
              {error}
              <Button variant="ghost" size="sm" className="ml-2" onClick={() => setError(null)}>
                ×
              </Button>
            </div>
          ) : null}
          <Outlet context={outletContext} />
        </>
      )}
    </OrgAdminAppShell>
  );
};

export const WorkspaceStaffAccessMyPage: React.FC = () => {
  const { accessInput, canManage } = useStaffAccessOutlet();
  return <StaffAccessMyLauncherView accessInput={accessInput} canManage={canManage} />;
};

/** 앱·담당 통합 배정 */
export const OrgAdminAccessPage: React.FC = () => {
  const translate = useTranslate();
  const { members, setMembers, roles, loading, setError, reload, nav, goNav } =
    useStaffAccessOutlet();
  const dutyOptions = useMemo(() => listVisibleCompanyAppDutyAssignmentOptions(), []);
  const grantMode = nav.grantMode;

  if (loading) {
    return <PageListSkeleton rows={4} message={translate('ep.members.refresh')} />;
  }

  return (
    <>
      <div className="mb-4">
        <SegmentedControl
          fullWidth
          value={grantMode}
          onChange={(next) => {
            goNav({
              grantMode: next,
              memberId: null,
              intent: null,
              appId: next === 'apps' ? nav.appId : null,
              dutyKey: next === 'duties' ? nav.dutyKey : null,
            });
          }}
          aria-label={translate('ep.orgAdmin.navAccess')}
          activeClassName="bg-white text-slate-900 shadow-xs"
          options={[
            { value: 'apps', label: translate('ep.staffAccess.navAssign') },
            { value: 'duties', label: translate('ep.staffAccess.navDuties') },
          ]}
        />
      </div>

      {grantMode === 'apps' ? (
        <StaffAccessAppHomeView
          members={members}
          roles={roles}
          mode="apps"
          initialAppId={nav.appId}
          intentGrant={nav.intent === 'grant'}
          onError={setError}
          onMembersUpdated={(updater) =>
            setMembers((prev) => mapMembersUpdated(prev, updater, roles))
          }
          onOpenMember={(memberId, appId) => {
            goNav({ memberId, appId, grantMode: 'apps' });
          }}
          onFeatureKeyChange={(_key, appId) => {
            goNav({ appId, grantMode: 'apps', memberId: null, intent: null });
          }}
          onClearIntent={() => goNav({ intent: null, grantMode: 'apps' })}
        />
      ) : (
        <StaffAccessAppHomeView
          members={members}
          mode="duties"
          options={dutyOptions}
          initialFeatureKey={nav.dutyKey}
          intentGrant={nav.intent === 'grant'}
          onError={setError}
          onMembersUpdated={(updater) =>
            setMembers((prev) => mapMembersUpdated(prev, updater, roles))
          }
          onOpenMember={(memberId) => {
            goNav({ memberId, grantMode: 'duties', appId: null });
          }}
          onFeatureKeyChange={(key) => {
            goNav({
              dutyKey: key,
              grantMode: 'duties',
              appId: null,
              memberId: null,
              intent: null,
            });
          }}
          onClearIntent={() => goNav({ intent: null, grantMode: 'duties' })}
        />
      )}

      <div className="mt-2 flex justify-end">
        <Button variant="ghost" size="sm" onClick={() => void reload()}>
          {translate('ep.members.refresh')}
        </Button>
      </div>
    </>
  );
};

/** 구 `/app-access/assign` → `/access?mode=apps` (+기존 쿼리 유지) */
export const OrgAdminLegacyAssignRedirect: React.FC = () => {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  params.set('mode', 'apps');
  params.delete('duty');
  return <Navigate to={`${ORG_ADMIN_ACCESS}?${params.toString()}`} replace />;
};

/** 구 `/app-access/duties` → `/access?mode=duties` (+기존 쿼리 유지) */
export const OrgAdminLegacyDutiesRedirect: React.FC = () => {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  params.set('mode', 'duties');
  return <Navigate to={`${ORG_ADMIN_ACCESS}?${params.toString()}`} replace />;
};

/** @deprecated → OrgAdminAccessPage */
export const WorkspaceStaffAccessAssignPage = OrgAdminAccessPage;
/** @deprecated → OrgAdminAccessPage */
export const WorkspaceStaffAccessDutiesPage = OrgAdminAccessPage;

/** @deprecated */
export const WorkspaceStaffAccessPage = WorkspaceStaffAccessMyPage;
