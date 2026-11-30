import { useEffect } from 'react';
import type { ObjectiveNode } from '../domain/mboObjectiveNode';
import type { PortfolioProject } from '../domain/projectPortfolioEngine';
import { MboService } from '../services/mboService';

type EnsureDefaultProjectQuery = {
  refetch?: () => unknown;
} | null | undefined;

export function useMboEnsureDefaultProject(args: {
  orgId: string | null | undefined;
  selectedObjective: ObjectiveNode | undefined;
  portfolioProjects: PortfolioProject[];
  projectQuery: EnsureDefaultProjectQuery;
  setSelectedProjectId: (id: string) => void;
}) {
  const { orgId, selectedObjective, portfolioProjects, projectQuery, setSelectedProjectId } = args;

  useEffect(() => {
    if (!orgId || !selectedObjective?.id) return;
    const hasProject = portfolioProjects.some((p) => p.objectiveId === selectedObjective.id);
    if (hasProject) return;
    let cancelled = false;
    void MboService.ensureDefaultProject(orgId, {
      id: selectedObjective.id,
      title: selectedObjective.title,
      owner_id: selectedObjective.ownerId ?? null,
      owner_name: selectedObjective.ownerName,
      start_date: selectedObjective.startDate,
      target_date: selectedObjective.targetDate,
    })
      .then((project) => {
        if (cancelled) return;
        setSelectedProjectId(project.id);
        void projectQuery?.refetch?.();
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [
    orgId,
    selectedObjective?.id,
    selectedObjective?.title,
    selectedObjective?.ownerName,
    selectedObjective?.startDate,
    selectedObjective?.targetDate,
    selectedObjective?.ownerId,
    portfolioProjects,
    projectQuery,
    setSelectedProjectId,
  ]);
}