import React from 'react';
import { useActiveUser } from '@/shared/session/useActiveUser';
import { AccessDeniedBanner } from '@/pages/settings/DynamicRoleSettingsPage';
import { buildAccessMemberFromActiveUser, canManageTrainingAck } from '@/domain/permissions';

export function useTrainingManageAccess(): boolean {
  const active = useActiveUser();
  return canManageTrainingAck(buildAccessMemberFromActiveUser(active));
}

export const TrainingManageGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const allowed = useTrainingManageAccess();
  if (!allowed) return <AccessDeniedBanner />;
  return <>{children}</>;
};
