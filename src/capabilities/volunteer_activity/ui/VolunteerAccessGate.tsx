import React from 'react';
import { useActiveUser } from '@/shared/session/useActiveUser';
import { buildAccessMemberFromActiveUser } from '@/domain/permissions';
import { canManageVolunteerActivity } from '../domain/volunteerActivityEngine';
import { AccessDeniedBanner } from '@/pages/settings/DynamicRoleSettingsPage';

export function useVolunteerManageAccess(): boolean {
  const active = useActiveUser();
  const member = buildAccessMemberFromActiveUser(active);
  return canManageVolunteerActivity({
    role: member.role ?? null,
    permissions: (member.permissions as Record<string, boolean>) ?? {},
  });
}

export const VolunteerManageGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const allowed = useVolunteerManageAccess();
  if (!allowed) return <AccessDeniedBanner />;
  return <>{children}</>;
};
