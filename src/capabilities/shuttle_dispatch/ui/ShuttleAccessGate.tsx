import React from 'react';
import { useActiveUser } from '@/shared/session/useActiveUser';
import { buildAccessMemberFromActiveUser } from '@/domain/permissions';
import { canManageShuttle } from '../domain/shuttleRosterEngine';
import { AccessDeniedBanner } from '@/pages/settings/DynamicRoleSettingsPage';

export function useShuttleManageAccess(): boolean {
  const active = useActiveUser();
  const member = buildAccessMemberFromActiveUser(active);
  return canManageShuttle({
    role: member.role ?? null,
    permissions: (member.permissions as Record<string, boolean>) ?? {},
  });
}

export const ShuttleManageGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const allowed = useShuttleManageAccess();
  if (!allowed) return <AccessDeniedBanner />;
  return <>{children}</>;
};
