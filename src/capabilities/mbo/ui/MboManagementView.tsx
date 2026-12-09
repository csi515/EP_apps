import React, { type ReactNode } from 'react';
import { WorkPageFrame } from '@/shared/components/ui/WorkPageFrame';
import { MboWorkspaceProvider, useMboWorkspace } from './MboWorkspaceContext';
import { MboManagementOverlayStack } from './MboManagementOverlayStack';
import { MboProjectsView } from './MboProjectsView';

function MboWorkspaceChrome({ children }: { children: ReactNode }) {
  const ws = useMboWorkspace();
  const progressActive = Boolean(
    ws.objQuery?.isFetching || ws.projectQuery?.isFetching || ws.logQuery?.isFetching,
  );

  return (
    <WorkPageFrame width="hub" progressActive={progressActive}>
      {children}
      <MboManagementOverlayStack ws={ws} />
    </WorkPageFrame>
  );
}

/** 워크스페이스 하위 페이지 공통 래퍼 (Provider + Frame + Overlay) */
export function MboWorkspacePageRoot({ children }: { children: ReactNode }) {
  return (
    <MboWorkspaceProvider>
      <MboWorkspaceChrome>{children}</MboWorkspaceChrome>
    </MboWorkspaceProvider>
  );
}

/** 산업 셸·단일 진입 — 실행 과제(개요 통합) */
export const MboManagementView: React.FC = () => (
  <MboWorkspacePageRoot>
    <MboProjectsView />
  </MboWorkspacePageRoot>
);
