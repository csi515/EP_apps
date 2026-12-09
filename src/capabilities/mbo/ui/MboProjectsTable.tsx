import React, { useEffect } from 'react';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Pagination } from '@/shared/components/ui/Pagination';
import { SelectableCard } from '@/shared/components/ui/SelectableCard';
import { ResponsiveTable, type ResponsiveColumn } from '@/shared/components/ui/ResponsiveTable';
import { useClientPagination } from '@/shared/hooks/useClientPagination';
import { toProjectExecutionStatus } from '../domain/mboEngine';
import {
  isPortfolioProjectCompleted,
  type PortfolioProject,
} from '../domain/projectPortfolioEngine';
import { MBO_COPY } from './mboUiCopy';

function projectExecutionLabel(status: PortfolioProject['status']): string {
  const exec = toProjectExecutionStatus(status);
  if (exec === 'planned') return MBO_COPY.projectStatusPlanned;
  if (exec === 'completed') return MBO_COPY.projectStatusCompleted;
  return MBO_COPY.projectStatusInProgress;
}

type Props = {
  projects: PortfolioProject[];
  viewerUserId: string;
  onOpen: (projectId: string) => void;
  onDelete?: (projectId: string) => void;
  onCreateGoal?: () => void;
  /** 필터 변경 시 페이지 리셋용 키 */
  filterKey?: string;
};

function formatRange(start: string, end: string): string {
  return `${start.slice(0, 10)} ~ ${end.slice(0, 10)}`;
}

export function MboProjectsTable({
  projects,
  viewerUserId,
  onOpen,
  onDelete,
  onCreateGoal,
  filterKey = '',
}: Props) {
  const { page, pageSize, total, pagedItems, setPage, setPageSize } = useClientPagination(
    projects,
    20,
  );

  useEffect(() => {
    setPage(1);
  }, [filterKey, setPage]);

  if (projects.length === 0) {
    return (
      <div className="space-y-3" data-testid="mbo-projects-table-empty">
        <EmptyState title={MBO_COPY.emptyGoalsNoData} description={MBO_COPY.emptyScheduleHint} />
        {onCreateGoal ? (
          <div className="flex justify-center">
            <Button variant="primary" onClick={onCreateGoal}>
              {MBO_COPY.createGoal}
            </Button>
          </div>
        ) : null}
      </div>
    );
  }

  const rows = pagedItems.map((p) => {
    const baselineStart = p.baselineStartDate || p.startDate;
    const baselineEnd = p.baselineTargetDate || p.targetDate;
    const changed =
      baselineStart.slice(0, 10) !== p.startDate.slice(0, 10) ||
      baselineEnd.slice(0, 10) !== p.targetDate.slice(0, 10);
    const canEdit = Boolean(p.ownerId && p.ownerId === viewerUserId);
    const completed = isPortfolioProjectCompleted(p);
    return { p, baselineStart, baselineEnd, changed, canEdit, completed };
  });
  type Row = (typeof rows)[number];
  const columns: ResponsiveColumn<Row>[] = [
    {
      key: 'title',
      header: MBO_COPY.projectTableTitle,
      className: 'max-w-[16rem]',
      headerClassName: 'min-w-[10rem]',
      render: ({ p, completed }) => (
        <>
          <SelectableCard
            type="button"
            appearance="plain" fullWidth={false} className="truncate rounded font-semibold text-slate-900 hover:underline"
            onClick={() => onOpen(p.id)}
          >
            {p.title}
          </SelectableCard>
          {completed ? (
            <span className="ml-1.5 inline-flex rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
              {MBO_COPY.projectCompletedBadge}
            </span>
          ) : null}
        </>
      ),
    },
    {
      key: 'owner',
      header: MBO_COPY.projectTableOwner,
      headerClassName: 'min-w-[5rem]',
      cellClassName: 'text-slate-700',
      render: ({ p }) => p.ownerName,
    },
    {
      key: 'baseline',
      header: MBO_COPY.projectTableBaseline,
      headerClassName: 'min-w-[9rem]',
      cellClassName: 'tabular-nums text-slate-600',
      render: ({ baselineStart, baselineEnd }) => formatRange(baselineStart, baselineEnd),
    },
    {
      key: 'current',
      header: MBO_COPY.projectTableCurrent,
      headerClassName: 'min-w-[9rem]',
      cellClassName: 'tabular-nums text-slate-800',
      render: ({ p, changed }) => (
        <>
          {formatRange(p.startDate, p.targetDate)}
          {changed ? (
            <span className="ml-1 text-[10px] font-semibold text-amber-700">
              {MBO_COPY.projectTableScheduleChanged}
            </span>
          ) : null}
        </>
      ),
    },
    {
      key: 'progress',
      header: MBO_COPY.projectTableProgress,
      headerClassName: 'min-w-[4rem]',
      cellClassName: 'tabular-nums font-semibold text-slate-900',
      render: ({ p }) => `${p.progressRate}%`,
    },
    {
      key: 'status',
      header: MBO_COPY.projectTableStatus,
      headerClassName: 'min-w-[4.5rem]',
      cellClassName: 'text-slate-700',
      render: ({ p }) => projectExecutionLabel(p.status),
    },
    {
      key: 'actions',
      header: MBO_COPY.projectTableActions,
      align: 'right',
      headerClassName: 'min-w-[6rem]',
      render: ({ p, canEdit }) => (
        <div className="flex justify-end gap-1">
          {canEdit ? (
            <>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={MBO_COPY.projectTableEdit}
                onClick={() => onOpen(p.id)}
              >
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              {onDelete ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={MBO_COPY.projectTableDelete}
                  onClick={() => onDelete(p.id)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </>
          ) : (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={MBO_COPY.projectTableView}
              onClick={() => onOpen(p.id)}
            >
              <Eye className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-3" data-testid="mbo-projects-table">
      <ResponsiveTable
        data={rows}
        columns={columns}
        keyExtractor={(r) => r.p.id}
        density="compact"
        rowClassName={(r) => (r.completed ? 'bg-emerald-50/40' : undefined)}
      />
      <Pagination
        current={page}
        pageSize={pageSize}
        total={total}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
      />
    </div>
  );
}
