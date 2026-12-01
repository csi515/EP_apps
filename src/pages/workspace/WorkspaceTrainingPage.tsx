import React, { Suspense, lazy, type ReactNode } from 'react';
import { ClipboardList, GraduationCap } from 'lucide-react';
import { TRAINING_COPY } from '@/capabilities/training_ack/ui/trainingUiCopy';
import { LoadingScreen } from '@/shared/components/LoadingScreen';
import { WorkAppShell } from '@/shared/components/layout/WorkAppShell';

const TrainingMyView = lazy(() =>
  import('@/capabilities/training_ack').then((m) => ({ default: m.TrainingMyView })),
);
const TrainingManagePage = lazy(() =>
  import('@/capabilities/training_ack').then((m) => ({ default: m.TrainingManagePage })),
);

function TrainingAppShell({ children }: { children: ReactNode }) {
  return (
    <WorkAppShell
      title={TRAINING_COPY.appTitle}
      items={[
        {
          to: '/workspace/training',
          label: TRAINING_COPY.tabMine,
          icon: <GraduationCap className="h-4 w-4" />,
          end: true,
        },
        {
          to: '/workspace/training/manage',
          label: TRAINING_COPY.tabManage,
          icon: <ClipboardList className="h-4 w-4" />,
        },
      ]}
    >
      {children}
    </WorkAppShell>
  );
}

export const WorkspaceTrainingMyPage: React.FC = () => (
  <TrainingAppShell>
    <Suspense fallback={<LoadingScreen message="교육관리 로딩…" />}>
      <TrainingMyView />
    </Suspense>
  </TrainingAppShell>
);

export const WorkspaceTrainingManagePage: React.FC = () => (
  <TrainingAppShell>
    <Suspense fallback={<LoadingScreen message="교육 관리 로딩…" />}>
      <TrainingManagePage />
    </Suspense>
  </TrainingAppShell>
);
