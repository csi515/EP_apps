import React, { Suspense, lazy } from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { ListChecks, CalendarRange } from 'lucide-react';
import { LoadingScreen } from '@/shared/components/LoadingScreen';
import { WorkAppShell } from '@/shared/components/layout/WorkAppShell';
import { MBO_COPY } from '@/capabilities/mbo/ui/mboUiCopy';

const MboWorkspacePageRoot = lazy(() =>
  import('@/capabilities/mbo').then((m) => ({ default: m.MboWorkspacePageRoot })),
);
const MboProjectsView = lazy(() =>
  import('@/capabilities/mbo').then((m) => ({ default: m.MboProjectsView })),
);
const MboMatrixView = lazy(() =>
  import('@/capabilities/mbo').then((m) => ({ default: m.MboMatrixView })),
);

/** 셸 + Provider 유지 — 하위 탭 전환 시 workspace 상태 보존 */
export const WorkspaceMboLayoutPage: React.FC = () => (
  <WorkAppShell
    title={MBO_COPY.appShellTitle}
    items={[
      {
        to: '/workspace/mbo/projects',
        label: MBO_COPY.navProjects,
        icon: <ListChecks className="h-4 w-4" />,
      },
      {
        to: '/workspace/mbo/matrix',
        label: MBO_COPY.navMatrix,
        icon: <CalendarRange className="h-4 w-4" />,
      },
    ]}
  >
    <Suspense fallback={<LoadingScreen message="MBO 화면 로딩…" />}>
      <MboWorkspacePageRoot>
        <Outlet />
      </MboWorkspacePageRoot>
    </Suspense>
  </WorkAppShell>
);

/** 개요 제거 — 실행 과제로 리다이렉트 */
export const WorkspaceMboOverviewPage: React.FC = () => (
  <Navigate to="/workspace/mbo/projects" replace />
);

export const WorkspaceMboProjectsPage: React.FC = () => (
  <Suspense fallback={<LoadingScreen message="MBO 실행 과제 로딩…" />}>
    <MboProjectsView />
  </Suspense>
);

export const WorkspaceMboMatrixPage: React.FC = () => (
  <Suspense fallback={<LoadingScreen message="MBO 월간 매트릭스 로딩…" />}>
    <MboMatrixView />
  </Suspense>
);

/** @deprecated 호환 — 실행 과제 진입 */
export const WorkspaceMboPage = WorkspaceMboProjectsPage;
