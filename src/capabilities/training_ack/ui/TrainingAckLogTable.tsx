import React from 'react';
import { Pagination } from '@/shared/components/ui/Pagination';
import { useClientPagination } from '@/shared/hooks/useClientPagination';
import { formatAckedAt } from '../domain/trainingAckEngine';
import type { TrainingAcknowledgmentRow } from '../trainingAckService';
import { TRAINING_COPY } from './trainingUiCopy';
import { ResponsiveTable, type ResponsiveColumn } from '@/shared/components/ui/ResponsiveTable';

type Props = {
  rows: TrainingAcknowledgmentRow[];
  memberName: (id: string) => string;
};

export function TrainingAckLogTable({ rows, memberName }: Props) {
  const { page, pageSize, total, pagedItems, setPage, setPageSize } = useClientPagination(
    rows,
    20,
  );

  if (rows.length === 0) {
    return <p className="text-xs text-slate-500">{TRAINING_COPY.logsEmpty}</p>;
  }
  const columns: ResponsiveColumn<(typeof pagedItems)[number]>[] = [
    { key: 'member', header: TRAINING_COPY.memberCol, render: (a) => memberName(a.member_id) },
    {
      key: 'ackedAt',
      header: TRAINING_COPY.ackedAtCol,
      cellClassName: 'font-medium text-slate-800',
      render: (a) => formatAckedAt(a.acked_at),
    },
    { key: 'revision', header: TRAINING_COPY.revisionCol, render: (a) => `r${a.course_revision}` },
  ];
  return (
    <div className="space-y-2">
      <ResponsiveTable
        data={pagedItems}
        columns={columns}
        keyExtractor={(a) => a.id}
        density="compact"
        framed={false}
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
