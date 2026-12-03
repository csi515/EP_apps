import React from 'react';
import { useActiveUser } from '@/shared/session/useActiveUser';
import { buildAccessMemberFromActiveUser } from '@/domain/permissions';
import { canManageMealSurveyActivity } from '../domain/mealSurveyEngine';
import { AccessDeniedBanner } from '@/pages/settings/DynamicRoleSettingsPage';

export function useMealSurveyManageAccess(): boolean {
  const active = useActiveUser();
  const member = buildAccessMemberFromActiveUser(active);
  return canManageMealSurveyActivity({
    role: member.role ?? null,
    permissions: (member.permissions as Record<string, boolean>) ?? {},
  });
}

export const MealSurveyManageGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const allowed = useMealSurveyManageAccess();
  if (!allowed) return <AccessDeniedBanner />;
  return <>{children}</>;
};
