import React, { useMemo } from 'react';
import { PageHeader } from '@/shared/components/ui';
import { MboPlanActualMatrixView } from './MboPlanActualMatrixView';
import { MBO_COPY } from './mboUiCopy';
import { useMboWorkspace } from './MboWorkspaceContext';
import {
  filterProjectsByCompletion,
  filterProjectsByOwners,
} from '../domain/projectPortfolioEngine';

/** MBO 월간 계획·실적 매트릭스 */
export const MboMatrixView: React.FC = () => {
  const ws = useMboWorkspace();
  const {
    orgId,
    isManager,
    selectedMemberUserIds,
    portfolioProjects,
    matrixYear,
    setMatrixYear,
    viewerUserId,
    projectCompletionFilter,
    ganttCheckinOnly,
    missingMonthlyProjectIds,
  } = ws;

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

  return (
    <div className="space-y-3">
      <PageHeader
        title={MBO_COPY.navMatrix}
        description={MBO_COPY.matrixSubtitle}
        density="compact"
      />

      <section data-testid="mbo-main-panel">
        {orgId ? (
          <MboPlanActualMatrixView
            organizationId={orgId}
            year={matrixYear}
            onYearChange={setMatrixYear}
            projects={filteredPortfolioProjects}
            viewerUserId={viewerUserId ?? ''}
            editableProjectIds={editableProjectIds}
            selectedOwnerIds={selectedMemberUserIds}
          />
        ) : null}
      </section>
    </div>
  );
};
