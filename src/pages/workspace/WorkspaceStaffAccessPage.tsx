import React, { useMemo, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { useTranslate } from '@refinedev/core';
import { KeyRound, Network, Shield, Users } from 'lucide-react';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { PageHeader } from '@/shared/components/ui/PageHeader';
import { Button } from '@/shared/components/ui/Button';
import { WorkAppShell } from '@/shared/components/layout/WorkAppShell';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { StorageService } from '@/services/storage';
import {
  buildAccessMemberFromActiveUser,
  canManageOrgStructure,
  canManageRoles,
} from '@/domain/permissions';
import {
  buildCompanyAppAccessInputFromStorageUser,
  resolveOrgAdminDelegation,
} from '@/pages/workspace/companyAppAccess';
import type { PublishedCompanyAppId } from '@/pages/workspace/publishedCompanyApps';
import { useOrgMembersDirectory } from '@/pages/members/useOrgMembersDirectory';
import type { AdminMemberDirectoryRow } from '@/core/organizations/services/orgMemberAdminService';
import { StaffAccessMyLauncherView } from './staffAccess/StaffAccessMyLauncherView';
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

/**
 * 조직 관리 화면 권한 — 관리자(admin) 또는 위임자(직급 + 개인 feature_permissions 병합).
 * - canMembers: members:manage → 임직원 탭
 * - canManage: roles:assign → 임직원 행의 직급·앱 권한(상승 방지는 서버)
 * - canStructure: org_structure:manage / manager 역할 → 조직도
 * - isFull: 관리자(admin) → 직급 템플릿(직급·권한 탭) 편집. 직접 쓰기는 RLS(057→059)로 admin 만 가능
 */
function useOrgAdminScreens(activeUser: ReturnType<typeof StorageService.getActiveUser>) {
  const access = useMemo(() => buildAccessMemberFromActiveUser(activeUser), [activeUser]);
  const member = { ...access, role: activeUser?.role ?? access.role };
  const delegation = resolveOrgAdminDelegation(buildCompanyAppAccessInputFromStorageUser(activeUser));
  return {
    isFull: delegation.full,
    canMembers: delegation.members,
    canManage: delegation.full || canManageRoles(member),
    canStructure: delegation.structure || canManageOrgStructure(member),
  };
}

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
  canMembers,
  canManage,
  canStructure,
  isFull,
  children,
}: {
  canMembers: boolean;
  canManage: boolean;
  canStructure: boolean;
  isFull: boolean;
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
          visible: canMembers || canManage || canStructure,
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
          visible: isFull,
        },
        /** 앱·담당은 임직원 행 모달로 일원화 — 레거시 /access 는 리다이렉트 유지 */
      ]}
    >
      {children}
    </WorkAppShell>
  );
}

function useStaffAccessOutlet(): StaffAccessOutletContext {
  return useOutletContext<StaffAccessOutletContext>();
}

/** 조직 관리 index — 관리자→임직원, 그 외→내 권한 */
export const OrgAdminIndexRedirect: React.FC = () => {
  const activeUser = StorageService.getActiveUser();
  const { canMembers, canManage, canStructure } = useOrgAdminScreens(activeUser);
  if (canMembers || canManage || canStructure) {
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
  const { isFull, canMembers, canManage, canStructure } = useOrgAdminScreens(activeUser);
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

  const accessInput = useMemo(
    () => buildCompanyAppAccessInputFromStorageUser(activeUser),
    [activeUser],
  );

  const manageDeniedRedirect = onManagePath && !(canManage || canMembers) ? ORG_ADMIN_MY : null;
  const membersDeniedRedirect =
    location.pathname.startsWith(ORG_ADMIN_MEMBERS) && !(canMembers || canManage || canStructure)
      ? ORG_ADMIN_MY
      : null;
  const orgDeniedRedirect =
    location.pathname.startsWith(ORG_ADMIN_ORGANIZATION) && !canStructure
      ? ORG_ADMIN_MY
      : null;
  const rolesDeniedRedirect =
    location.pathname.startsWith(ORG_ADMIN_ROLES) && !isFull ? ORG_ADMIN_MY : null;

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

  return (
    <OrgAdminAppShell
      canMembers={canMembers}
      canManage={canManage}
      canStructure={canStructure}
      isFull={isFull}
    >
      {onMyPath ? (
        <WorkPageFrame width="hub" data-testid="workspace-org-admin">
          <PageHeader
            icon={<KeyRound className="h-5 w-5" />}
            title={translate('ep.staffAccess.navMine')}
            description={translate('ep.staffAccess.mode.mine')}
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

/**
 * 레거시 `/org-admin/access` → 임직원(+앱 모달 딥링크).
 * 앱·담당 설정은 MemberList 행 모달로 일원화.
 */
export const OrgAdminAccessPage: React.FC = () => {
  const location = useLocation();
  const nav = parseStaffAccessSearch(location.search);
  const params = new URLSearchParams();
  if (nav.memberId) params.set('appAccess', nav.memberId);
  const q = params.toString();
  return <Navigate to={q ? `${ORG_ADMIN_MEMBERS}?${q}` : ORG_ADMIN_MEMBERS} replace />;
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
