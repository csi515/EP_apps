import React from 'react';
import { Navigate } from 'react-router-dom';

/** @deprecated 조직 관리 WorkAppShell(`/workspace/org-admin`)로 통합됨 */
export const OrgAdminHubPage: React.FC = () => {
  return <Navigate to="/workspace/org-admin" replace />;
};
