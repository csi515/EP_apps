import React from 'react';
import { useActiveUser } from '@/shared/session/useActiveUser';
import { buildAccessMemberFromActiveUser } from '@/domain/permissions';
import { canManageOfficeSupplyRequest } from '../domain/officeSupplyRequestEngine';
import { AccessDeniedBanner } from '@/pages/settings/DynamicRoleSettingsPage';

export function useOfficeSupplyManageAccess(): boolean {
  const active = useActiveUser();
  const member = buildAccessMemberFromActiveUser(active);
  return canManageOfficeSupplyRequest({
    role: member.role ?? null,
    permissions: (member.permissions as Record<string, boolean>) ?? {},
  });
}

export const OfficeSupplyManageGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const allowed = useOfficeSupplyManageAccess();
  if (!allowed) return <AccessDeniedBanner />;
  return <>{children}</>;
};
