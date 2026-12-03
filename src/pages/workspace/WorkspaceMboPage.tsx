import React, { Suspense, lazy } from 'react';
import { Outlet } from 'react-router-dom';
import { LayoutDashboard, ListChecks, CalendarRange } from 'lucide-react';
import { LoadingScreen } from '@/shared/components/LoadingScreen';
import { WorkAppShell } from '@/shared/components/layout/WorkAppShell';
import { MBO_COPY } from '@/capabilities/mbo/ui/mboUiCopy';

const MboWorkspacePageRoot = lazy(() =>
  import('@/capabilities/mbo').then((m) => ({ default: m.MboWorkspacePageRoot })),
);
const MboOverviewView = lazy(() =>
  import('@/capabilities/mbo').then((m) => ({ default: m.MboOverviewView })),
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
        to: '/workspace/mbo',
        label: MBO_COPY.navOverview,
        icon: <LayoutDashboard className="h-4 w-4" />,
        end: true,
      },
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

export const WorkspaceMboOverviewPage: React.FC = () => (
  <Suspense fallback={<LoadingScreen message="MBO 개요 로딩…" />}>
    <MboOverviewView />
  </Suspense>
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

/** @deprecated 호환 — 레이아웃으로 위임하지 않음(중첩 라우트 index 사용) */
export const WorkspaceMboPage = WorkspaceMboOverviewPage;
