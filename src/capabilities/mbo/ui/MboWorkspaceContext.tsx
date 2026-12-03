import React, { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  useMboManagementWorkspace,
  type MboManagementWorkspace,
} from '../hooks/useMboManagementWorkspace';

export type MboWorkspaceContextValue = MboManagementWorkspace & {
  goProjects: () => void;
};

const MboWorkspaceContext = createContext<MboWorkspaceContextValue | null>(null);

export function MboWorkspaceProvider({ children }: { children: ReactNode }) {
  const ws = useMboManagementWorkspace();
  const navigate = useNavigate();
  const location = useLocation();

  const value = useMemo((): MboWorkspaceContextValue => {
    const goProjects = () => {
      if (!location.pathname.includes('/workspace/mbo/projects')) {
        navigate('/workspace/mbo/projects');
      }
    };
    return {
      ...ws,
      goProjects,
      focusObjectiveOnSchedule: (opts) => {
        ws.focusObjectiveOnSchedule(opts);
        goProjects();
      },
      openFirstMissingMonthly: () => {
        ws.openFirstMissingMonthly();
        goProjects();
      },
    };
  }, [ws, navigate, location.pathname]);

  return <MboWorkspaceContext.Provider value={value}>{children}</MboWorkspaceContext.Provider>;
}

export function useMboWorkspace(): MboWorkspaceContextValue {
  const ctx = useContext(MboWorkspaceContext);
  if (!ctx) {
    throw new Error('useMboWorkspace must be used within MboWorkspaceProvider');
  }
  return ctx;
}
