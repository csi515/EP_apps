import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, PageHeader } from '@/shared/components/ui';
import { MboCycleStatusBar } from './MboCycleStatusBar';
import { MboManagerKpiStrip } from './MboManagerKpiStrip';
import { MboAlignmentContextStrip } from './MboAlignmentContextStrip';
import { MboAlignmentSlotModal } from './MboAlignmentSlotModal';
import { MboUsageSteps } from './MboUsageSteps';
import { MboHubSummaryCards } from './MboHubSummaryCards';
import { MboHubPrimaryNav } from './MboHubPrimaryNav';
import { MBO_COPY } from './mboUiCopy';
import { useMboWorkspace } from './MboWorkspaceContext';
import type { AlignmentSlot } from '../domain/mboOrgAlignedTreeEngine';

/** MBO 개요 — 사이클·정렬·KPI·생성 CTA */
export const MboOverviewView: React.FC = () => {
  const ws = useMboWorkspace();
  const navigate = useNavigate();
  const [alignmentModalSlot, setAlignmentModalSlot] = useState<AlignmentSlot | null>(null);

  const {
    goalsLocked,
    canManagerCreateWhileLocked,
    openCreateObjectiveModal,
    orgId,
    isOrgAdmin,
    setCycleSettings,
    isManager,
    setDetailObjectiveId,
    managerKpis,
    hubSummary,
    setListScope,
    setSelectedObjectiveId,
    alignmentContext,
    objectives,
    dashboardView,
    setDashboardView,
    listScope,
  } = ws;

  const pageTitle = isManager ? MBO_COPY.appTitleManager : MBO_COPY.appTitle;
  const pageSubtitle = isManager ? MBO_COPY.appSubtitleManager : MBO_COPY.appSubtitle;
  const createDisabled = goalsLocked && !canManagerCreateWhileLocked;
  const hasAnyGoal = objectives.length > 0;
  const showUsageSteps = !hasAnyGoal;
  const showAlignmentStrip =
    Boolean(alignmentContext.company || alignmentContext.department || alignmentContext.mine) ||
    listScope === 'mine' ||
    dashboardView === 'mine';
  const scopeMine = isManager ? dashboardView === 'mine' : listScope === 'mine';
  const segmentActive = 'bg-slate-800 text-white shadow-none';

  const seeUpstream = () => {
    setListScope('visible');
    if (isManager) setDashboardView('team_overview');
    navigate('/workspace/mbo/projects');
  };

  const openCreateFromEmptyMine = () => {
    if (createDisabled) return;
    openCreateObjectiveModal();
  };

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

      <MboHubPrimaryNav
        isManager={isManager}
        dashboardView={dashboardView}
        onDashboardViewChange={setDashboardView}
        listScope={listScope}
        onListScopeChange={setListScope}
        segmentActive={segmentActive}
      />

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

      {showAlignmentStrip ? (
        <MboAlignmentContextStrip
          context={alignmentContext}
          onSelectSlot={setAlignmentModalSlot}
          onEmptyScopeAction={!isManager ? seeUpstream : undefined}
          onEmptyMineAction={createDisabled ? undefined : openCreateFromEmptyMine}
          emptyMineHint={
            createDisabled ? MBO_COPY.lockBlockCreate : MBO_COPY.alignmentEmptyMineHint
          }
        />
      ) : null}

      <div className="space-y-2.5 border-t border-slate-200 pt-3">
        {isManager ? (
          <MboManagerKpiStrip
            kpis={managerKpis}
            managerMode
            scopeMine={scopeMine}
            mineAvg={hubSummary.mineAvg}
          />
        ) : (
          <MboHubSummaryCards hubSummary={hubSummary} />
        )}
      </div>

      <MboAlignmentSlotModal
        slot={alignmentModalSlot}
        context={alignmentContext}
        onClose={() => setAlignmentModalSlot(null)}
        onOpenDetail={(id) => {
          setSelectedObjectiveId(id);
          setDetailObjectiveId(id);
        }}
      />
    </div>
  );
};
