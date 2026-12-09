import React, { useEffect, useMemo } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Modal } from '@/shared/components/ui/Modal';
import { EmptyState } from '@/shared/components/ui/EmptyState';
import { Pagination } from '@/shared/components/ui/Pagination';
import { useClientPagination } from '@/shared/hooks/useClientPagination';
import {
  listAlignmentSlotRows,
  type AlignmentContext,
  type AlignmentSlot,
} from '../domain/mboOrgAlignedTreeEngine';
import { MBO_COPY } from './mboUiCopy';
import { mboStatusDotClass } from './mboStatusVisual';

type Props = {
  slot: AlignmentSlot | null;
  context: AlignmentContext;
  onClose: () => void;
  onOpenDetail: (objectiveId: string, slot: AlignmentSlot) => void;
};

function slotTitle(slot: AlignmentSlot): string {
  if (slot === 'company') return MBO_COPY.alignmentFocusCompany;
  if (slot === 'department') return MBO_COPY.alignmentFocusDept;
  return MBO_COPY.alignmentFocusMine;
}

export function MboAlignmentSlotModal({ slot, context, onClose, onOpenDetail }: Props) {
  const open = Boolean(slot);
  const rows = useMemo(() => (slot ? listAlignmentSlotRows(context, slot) : []), [slot, context]);
  const { page, pageSize, total, pagedItems, setPage, setPageSize } = useClientPagination(rows, 10);
  const showPagination = total > pageSize;

  useEffect(() => {
    setPage(1);
  }, [slot, setPage]);

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={slot ? slotTitle(slot) : ''}
      description={slot ? MBO_COPY.alignmentSlotCount(rows.length) : undefined}
      maxWidth="lg"
      intent="view"
      footer={
        <div className="flex w-full justify-end">
          <Button variant="outline" onClick={onClose}>
            닫기
          </Button>
        </div>
      }
    >
      <div className="space-y-2" data-testid="mbo-alignment-slot-modal">
        {rows.length === 0 ? (
          <EmptyState title={MBO_COPY.alignmentEmpty} description={MBO_COPY.alignmentEmptyHint} />
        ) : (
          <>
            <ul className="divide-y divide-slate-100 overflow-hidden rounded-lg border border-slate-200 bg-white">
              {pagedItems.map((obj) => (
                <li key={obj.id}>
                  <button
                    type="button"
                    className={[
                      'group flex min-h-12 w-full items-center gap-2.5 px-3 py-2.5 text-left',
                      'transition-colors hover:bg-slate-50 focus-visible:bg-slate-50',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-300',
                    ].join(' ')}
                    onClick={() => {
                      if (!slot) return;
                      onOpenDetail(obj.id, slot);
                    }}
                    data-testid={`mbo-alignment-row-${obj.id}`}
                  >
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${mboStatusDotClass(obj.status)}`}
                      aria-hidden
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-slate-900 group-hover:text-slate-950">
                        {obj.title}
                      </span>
                      <span className="mt-0.5 block truncate text-[11px] font-medium text-slate-500">
                        {[obj.departmentName, obj.ownerName].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            {showPagination ? (
              <Pagination
                current={page}
                pageSize={pageSize}
                total={total}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
              />
            ) : null}
          </>
        )}
      </div>
    </Modal>
  );
}
