import React, { Suspense, lazy, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LoadingScreen } from '@/shared/components/LoadingScreen';
import { SegmentedControl } from '@/shared/components/ui';
import { SOP_RISK_UI_COPY } from '@/capabilities/sop_risk_assessment/ui/sopRiskUiCopy';

const DesktopSopRiskMatrixView = lazy(() =>
  import('@/capabilities/sop_risk_assessment/components/DesktopSopRiskMatrixView').then((m) => ({
    default: m.DesktopSopRiskMatrixView,
  }))
);

const RiskApprovalInboxView = lazy(() =>
  import('@/capabilities/sop_risk_assessment/components/RiskApprovalInboxView').then((m) => ({
    default: m.RiskApprovalInboxView,
  }))
);

type SopRiskTab = 'documents' | 'inbox';

/** 작업 표준(SOP) 및 위험성평가 — 문서 작성 + 내 결재 */
export const WorkspaceSopRiskPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: SopRiskTab = searchParams.get('tab') === 'inbox' ? 'inbox' : 'documents';

  const options = useMemo(
    () => [
      { value: 'documents' as const, label: SOP_RISK_UI_COPY.tabDocuments },
      { value: 'inbox' as const, label: SOP_RISK_UI_COPY.tabInbox },
    ],
    []
  );

  return (
    <div className="space-y-3">
      <div className="print:hidden px-1">
        <SegmentedControl
          value={tab}
          options={options}
          fullWidth
          onChange={(next) => {
            if (next === 'inbox') {
              setSearchParams({ tab: 'inbox' });
            } else {
              setSearchParams({});
            }
          }}
          aria-label="작업표준 화면 구간"
        />
      </div>
      <Suspense fallback={<LoadingScreen message={SOP_RISK_UI_COPY.pageLoading} />}>
        {tab === 'inbox' ? <RiskApprovalInboxView /> : <DesktopSopRiskMatrixView />}
      </Suspense>
    </div>
  );
};
