import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, PageHeader } from '@/shared/components/ui';
import { MboCycleStatusBar } from './MboCycleStatusBar';
import { MboManagerKpiStrip } from './MboManagerKpiStrip';
import { MboUsageSteps } from './MboUsageSteps';
import { MboHubSummaryCards } from './MboHubSummaryCards';
import { MBO_COPY } from './mboUiCopy';
import { useMboWorkspace } from './MboWorkspaceContext';

/** MBO 개요 — 사이클·KPI·생성 CTA (정렬·내 목표 탭은 실행 과제로 일원화) */
export const MboOverviewView: React.FC = () => {
  const ws = useMboWorkspace();
  const navigate = useNavigate();

  const {
    goalsLocked,
    canManagerCreateWhileLocked,
    openCreateObjectiveModal,
    orgId,
    isOrgAdmin,
    setCycleSettings,
    isManager,
    managerKpis,
    hubSummary,
    objectives,
  } = ws;

  const pageTitle = isManager ? MBO_COPY.appTitleManager : MBO_COPY.appTitle;
  const pageSubtitle = isManager ? MBO_COPY.appSubtitleManager : MBO_COPY.appSubtitle;
  const createDisabled = goalsLocked && !canManagerCreateWhileLocked;
  const hasAnyGoal = objectives.length > 0;
  const showUsageSteps = !hasAnyGoal;

  return (
    <div className="space-y-3">
      <PageHeader
        title={pageTitle}
        description={pageSubtitle}
        density="compact"
        actions={
          <Button
            variant="primary"
            size="lg"
            disabled={createDisabled}
            title={
              createDisabled
                ? MBO_COPY.lockBlockCreate
                : goalsLocked
                  ? MBO_COPY.lockCreateManagerHint
                  : undefined
            }
            aria-disabled={createDisabled}
            data-testid="mbo-create-objective-open"
            onClick={openCreateObjectiveModal}
          >
            {MBO_COPY.createGoal}
          </Button>
        }
      />

      {createDisabled ? (
        <p className="text-[11px] font-medium text-amber-800">{MBO_COPY.lockBlockCreate}</p>
      ) : goalsLocked && canManagerCreateWhileLocked ? (
        <p className="text-[11px] font-medium text-slate-600">{MBO_COPY.lockCreateManagerHint}</p>
      ) : null}

      {showUsageSteps ? (
        <MboUsageSteps
          contentPanel="schedule"
          hasGoals={hasAnyGoal}
          createDisabled={createDisabled}
          onCreateGoal={openCreateObjectiveModal}
          onSelectSchedule={() => navigate('/workspace/mbo/projects')}
        />
      ) : null}

      <MboCycleStatusBar
        organizationId={orgId}
        canEditCycle={isOrgAdmin}
        onSettingsChange={setCycleSettings}
        isManager={isManager}
      />

      <div className="space-y-2.5 border-t border-slate-200 pt-3">
        {isManager ? (
          <MboManagerKpiStrip
            kpis={managerKpis}
            managerMode
            scopeMine={false}
            mineAvg={hubSummary.mineAvg}
          />
        ) : (
          <MboHubSummaryCards hubSummary={hubSummary} />
        )}
      </div>
    </div>
  );
};
