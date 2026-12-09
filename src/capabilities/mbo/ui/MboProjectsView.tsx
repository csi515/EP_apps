import React, { useMemo } from 'react';
import { AccordionSection, Badge, Button, ContentFadeIn, PageHeader } from '@/shared/components/ui';
import { MboHierarchyGanttView } from './MboHierarchyGanttView';
import { MboProjectsTable } from './MboProjectsTable';
import { MboProjectsPanelChrome } from './MboProjectsPanelChrome';
import { MboAlignmentContextStrip } from './MboAlignmentContextStrip';
import { MboAlignmentSlotModal } from './MboAlignmentSlotModal';
import { MboCycleStatusBar } from './MboCycleStatusBar';
import { MboGoalLockToggleButton } from './MboGoalLockToggleButton';
import { MboUsageSteps } from './MboUsageSteps';
import { MBO_COPY } from './mboUiCopy';
import { useMboWorkspace } from './MboWorkspaceContext';
import {
  filterProjectsByCompletion,
  filterProjectsByOwners,
} from '../domain/projectPortfolioEngine';

/** MBO 실행 과제 — 개요(사이클·KPI·잠금) + 표/간트 */
export const MboProjectsView: React.FC = () => {
  const ws = useMboWorkspace();
  const {
    goalsLocked,
    canManagerCreateWhileLocked,
    openCreateObjectiveModal,
    orgId,
    isOrgAdmin,
    isManager,
    cycleSettings,
    setCycleSettings,
    openObjectiveDetail,
    personQuery,
    setPersonQuery,
    selectedMemberUserIds,
    teamMemberChips,
    setSelectedMemberUserIds,
    setGanttCheckinOnly,
    ganttCheckinOnly,
    ganttSectionRef,
    hierarchyGanttRows,
    portfolioProjects,
    projectCategories,
    selectedProjectId,
    linkProjectToObjective,
    reloadProjectCategories,
    scheduleViewMode,
    setScheduleViewMode,
    openProjectFromGantt,
    handleDeleteProject,
    viewerUserId,
    projectCompletionFilter,
    setProjectCompletionFilter,
    missingMonthlyProjectIds,
    alignmentContext,
    alignmentModalSlot,
    setAlignmentModalSlot,
    managerKpis,
    hubSummary,
    objectives,
  } = ws;

  const createDisabled = goalsLocked && !canManagerCreateWhileLocked;
  const canToggleLock = Boolean(orgId) && (isManager || isOrgAdmin);
  const hasAnyGoal = objectives.length > 0;
  const showUsageSteps = !hasAnyGoal;
  const pageTitle = isManager ? MBO_COPY.appTitleManager : MBO_COPY.appTitle;
  const pageSubtitle = isManager ? MBO_COPY.appSubtitleManager : MBO_COPY.projectsSubtitle;
  const segmentActive = 'bg-slate-800 text-white shadow-none';

  const editableProjectIds = useMemo(() => {
    const ids = new Set<string>();
    for (const p of portfolioProjects) {
      if (p.ownerId && viewerUserId && p.ownerId === viewerUserId) ids.add(p.id);
    }
    return ids;
  }, [portfolioProjects, viewerUserId]);

  const filteredPortfolioProjects = useMemo(() => {
    let list = portfolioProjects;
    if (selectedMemberUserIds.length > 0) {
      list = filterProjectsByOwners(list, selectedMemberUserIds);
    }
    list = filterProjectsByCompletion(list, projectCompletionFilter);
    if (ganttCheckinOnly) {
      const missing = new Set(missingMonthlyProjectIds);
      list = list.filter((p) => missing.has(p.id));
    }
    return list;
  }, [
    portfolioProjects,
    selectedMemberUserIds,
    projectCompletionFilter,
    ganttCheckinOnly,
    missingMonthlyProjectIds,
  ]);

  const filteredGanttRows = useMemo(() => {
    const keep = new Set(filteredPortfolioProjects.map((p) => p.id));
    return hierarchyGanttRows.filter((r) => r.kind === 'project' && keep.has(r.id));
  }, [hierarchyGanttRows, filteredPortfolioProjects]);

  const clearFilters = () => {
    setGanttCheckinOnly(false);
    setProjectCompletionFilter('active');
    setSelectedMemberUserIds([]);
    setPersonQuery('');
  };

  const avgLabel = isManager ? MBO_COPY.kpiTeamAvg : MBO_COPY.hubMineAvg;
  const avgValue = isManager ? managerKpis.teamAverageProgress : hubSummary.mineAvg;
  /** 요약 라인에 건수+평균, 우측 배지는 평균 수치만 */
  const alignmentSummary = MBO_COPY.alignmentGoalsSummaryWithAvg(
    alignmentContext.companyCount,
    alignmentContext.departmentCount,
    avgLabel,
    avgValue,
  );

  const scrollToSchedule = () => {
    ganttSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-1.5">
      <PageHeader
        title={pageTitle}
        description={pageSubtitle}
        density="compact"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <MboGoalLockToggleButton
              organizationId={orgId}
              settings={cycleSettings}
              onSettingsChange={setCycleSettings}
              canToggle={canToggleLock}
            />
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
          </div>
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
          onSelectSchedule={scrollToSchedule}
        />
      ) : null}

      <MboCycleStatusBar
        organizationId={orgId}
        settings={cycleSettings}
        onSettingsChange={setCycleSettings}
        isManager={isManager}
      />

      <AccordionSection
        title={MBO_COPY.alignmentGoalsSummary}
        description={alignmentSummary}
        compact
        defaultOpen={false}
        meta={
          <Badge
            variant="neutral"
            size="sm"
            className="tabular-nums"
            title={MBO_COPY.alignmentAvgBadge(avgLabel, avgValue)}
            data-testid="mbo-alignment-avg-badge"
          >
            {avgValue}%
          </Badge>
        }
      >
        <div className="p-1" data-testid="mbo-alignment-accordion-body">
          <MboAlignmentContextStrip
            context={alignmentContext}
            onSelectSlot={setAlignmentModalSlot}
            onEmptyMineAction={
              createDisabled
                ? undefined
                : () => {
                    openCreateObjectiveModal();
                  }
            }
            emptyMineHint={
              createDisabled ? MBO_COPY.lockBlockCreate : MBO_COPY.alignmentEmptyMineHint
            }
          />
        </div>
      </AccordionSection>

      {ganttCheckinOnly ? (
        <p className="text-xs font-medium text-slate-700">
          {MBO_COPY.filterMissingReport}
          <Button variant="ghost" size="sm" className="ml-2" onClick={clearFilters}>
            {MBO_COPY.filterClear}
          </Button>
        </p>
      ) : null}

      <section ref={ganttSectionRef} className="min-h-[200px]" data-testid="mbo-main-panel">
        <ContentFadeIn motionKey={`schedule-${scheduleViewMode}-${projectCompletionFilter}`}>
          <div className="space-y-1">
            <MboProjectsPanelChrome
              isManager={isManager}
              scheduleViewMode={scheduleViewMode}
              onScheduleViewModeChange={setScheduleViewMode}
              completionFilter={projectCompletionFilter}
              onCompletionFilterChange={setProjectCompletionFilter}
              segmentActive={segmentActive}
              personQuery={personQuery}
              onPersonQueryChange={setPersonQuery}
              teamMemberChips={teamMemberChips}
              selectedMemberUserIds={selectedMemberUserIds}
              onChangeSelectedMembers={(ids) => {
                setSelectedMemberUserIds(ids);
                setGanttCheckinOnly(false);
              }}
              viewerUserId={viewerUserId}
            />
            {scheduleViewMode === 'table' ? (
              <MboProjectsTable
                projects={filteredPortfolioProjects}
                viewerUserId={viewerUserId ?? ''}
                onOpen={openProjectFromGantt}
                onDelete={handleDeleteProject}
                onCreateGoal={createDisabled ? undefined : openCreateObjectiveModal}
                filterKey={`${projectCompletionFilter}-${selectedMemberUserIds.join(',')}-${ganttCheckinOnly ? '1' : '0'}-${personQuery}`}
              />
            ) : (
              <MboHierarchyGanttView
                rows={filteredGanttRows}
                projects={filteredPortfolioProjects}
                categories={projectCategories}
                organizationId={orgId}
                selectedProjectId={selectedProjectId}
                scheduleEditable={false}
                editableProjectIds={editableProjectIds}
                onSelectProject={linkProjectToObjective}
                onOpenProjectSheet={openProjectFromGantt}
                onCategoriesChanged={() => void reloadProjectCategories()}
                onOpenCreateObjective={createDisabled ? undefined : openCreateObjectiveModal}
                onOpenObjectiveDetail={(id) => openObjectiveDetail(id)}
                onClearFilters={ganttCheckinOnly ? clearFilters : undefined}
              />
            )}
          </div>
        </ContentFadeIn>
      </section>

      <MboAlignmentSlotModal
        slot={alignmentModalSlot}
        context={alignmentContext}
        onClose={() => setAlignmentModalSlot(null)}
        onOpenDetail={(id, slot) => openObjectiveDetail(id, slot)}
      />
    </div>
  );
};
