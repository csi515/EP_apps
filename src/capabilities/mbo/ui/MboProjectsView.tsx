import React, { useMemo } from 'react';
import { Button, ContentFadeIn, PageHeader } from '@/shared/components/ui';
import { MboHierarchyGanttView } from './MboHierarchyGanttView';
import { MboProjectsTable } from './MboProjectsTable';
import { MboProjectsPanelChrome } from './MboProjectsPanelChrome';
import { MBO_COPY } from './mboUiCopy';
import { useMboWorkspace } from './MboWorkspaceContext';
import {
  filterProjectsByCompletion,
  filterProjectsByOwners,
} from '../domain/projectPortfolioEngine';

/** MBO 실행 과제 — 표 / 간트 */
export const MboProjectsView: React.FC = () => {
  const ws = useMboWorkspace();
  const {
    goalsLocked,
    canManagerCreateWhileLocked,
    openCreateObjectiveModal,
    orgId,
    isManager,
    setDetailObjectiveId,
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
  } = ws;

  const createDisabled = goalsLocked && !canManagerCreateWhileLocked;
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
    if (isManager && selectedMemberUserIds.length > 0) {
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
    isManager,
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

  return (
    <div className="space-y-3">
      <PageHeader
        title={MBO_COPY.navProjects}
        description={MBO_COPY.projectsSubtitle}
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
          <div className="space-y-2">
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
                onOpenObjectiveDetail={(id) => setDetailObjectiveId(id)}
                onClearFilters={ganttCheckinOnly ? clearFilters : undefined}
              />
            )}
          </div>
        </ContentFadeIn>
      </section>
    </div>
  );
};
