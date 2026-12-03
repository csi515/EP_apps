import React, { Suspense, lazy, type ReactNode } from 'react';
import { FileText, Inbox } from 'lucide-react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { LoadingScreen } from '@/shared/components/LoadingScreen';
import { WorkAppShell } from '@/shared/components/layout/WorkAppShell';
import { SOP_RISK_UI_COPY } from '@/capabilities/sop_risk_assessment/ui/sopRiskUiCopy';

const DesktopSopRiskMatrixView = lazy(() =>
  import('@/capabilities/sop_risk_assessment/components/DesktopSopRiskMatrixView').then((m) => ({
    default: m.DesktopSopRiskMatrixView,
  })),
);

const RiskApprovalInboxView = lazy(() =>
  import('@/capabilities/sop_risk_assessment/components/RiskApprovalInboxView').then((m) => ({
    default: m.RiskApprovalInboxView,
  })),
);

function SopRiskAppShell({ children }: { children: ReactNode }) {
  return (
    <WorkAppShell
      title="작업표준·위험성평가"
      items={[
        {
          to: '/workspace/sop-risk',
          label: SOP_RISK_UI_COPY.tabDocuments,
          icon: <FileText className="h-4 w-4" />,
          end: true,
        },
        {
          to: '/workspace/sop-risk/inbox',
          label: SOP_RISK_UI_COPY.tabInbox,
          icon: <Inbox className="h-4 w-4" />,
        },
      ]}
    >
      {children}
    </WorkAppShell>
  );
}

/** 문서 작성 */
export const WorkspaceSopRiskDocumentsPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  if (searchParams.get('tab') === 'inbox') {
    return <Navigate to="/workspace/sop-risk/inbox" replace />;
  }
  return (
    <SopRiskAppShell>
      <Suspense fallback={<LoadingScreen message={SOP_RISK_UI_COPY.pageLoading} />}>
        <DesktopSopRiskMatrixView />
      </Suspense>
    </SopRiskAppShell>
  );
};

/** 내 결재 */
export const WorkspaceSopRiskInboxPage: React.FC = () => (
  <SopRiskAppShell>
    <Suspense fallback={<LoadingScreen message={SOP_RISK_UI_COPY.pageLoading} />}>
      <RiskApprovalInboxView />
    </Suspense>
  </SopRiskAppShell>
);

/** @deprecated 호환 — 문서 페이지로 위임 */
export const WorkspaceSopRiskPage = WorkspaceSopRiskDocumentsPage;
