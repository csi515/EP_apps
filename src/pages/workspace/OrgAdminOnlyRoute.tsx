import React from 'react';
import { Navigate } from 'react-router-dom';
import { useOrganization } from '@/core/organizations/OrganizationProvider';
import { isOmnipotentOrgRole } from '@/core/auth/permissionsRole';

type Props = {
  children: React.ReactNode;
};

/**
 * 사업장 설정·Zero-Setup 마법사 등 관리자 전용 화면의 라우트 가드.
 * 관리자 = 조직 역할 admin 만(오너 결정, migration 059 — isOrgAdministratorRole, 레거시 super_admin 포함).
 * 그 외(직원·대표(owner)·director 포함)는 조용히 워크스페이스 홈으로 돌려보낸다.
 */
export function OrgAdminOnlyRoute({ children }: Props): React.JSX.Element {
  const { currentRole } = useOrganization();
  if (!isOmnipotentOrgRole(currentRole as string | null)) {
    return <Navigate to="/workspace" replace />;
  }
  return <>{children}</>;
}

/** 현재 사용자가 조직 관리자(admin)인지 — 셸 탭 가드용 */
export function useIsOrgAdminRole(): boolean {
  const { currentRole } = useOrganization();
  return isOmnipotentOrgRole(currentRole as string | null);
}
