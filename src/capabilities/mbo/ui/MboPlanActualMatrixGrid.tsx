import React from 'react';
import type {
  MatrixDualRow,
  MonthCellStatus,
  MboProjectMonthCellModel,
} from '../domain/mboPlanActualMatrixEngine';
import { summarizeMatrixRowYear } from '../domain/mboPlanActualMatrixEngine';
import { MboPlanActualMatrixCell } from './MboPlanActualMatrixCell';
import { MBO_COPY } from './mboUiCopy';

type Props = {
  year: number;
  rows: MatrixDualRow[];
  canEditProject: (projectId: string) => boolean;
  /** 과제별 달성률(progressRate). 실적 행에만 표시 */
  progressRateByProjectId?: ReadonlyMap<string, number>;
  onCommitText: (input: {
    projectId: string;
    month: number;
    kind: 'plan' | 'actual';
    value: string;
  }) => void;
};

const LEFT_TITLE = 'left-0';
const LEFT_OWNER = 'left-[8rem]';
const LEFT_KIND = 'left-[11.5rem]';
const RIGHT_ACHIEVE = 'right-0';
const RIGHT_YEAR = 'right-[3.5rem]';
const RIGHT_DEC = 'right-[7.5rem]';

function cellText(
  cell: MboProjectMonthCellModel | null | undefined,
  kind: 'plan' | 'actual',
): string | null {
  if (!cell) return null;
  return kind === 'plan' ? cell.planText : cell.actualText;
}

function cellStatus(
  cell: MboProjectMonthCellModel | null | undefined,
  kind: 'plan' | 'actual',
): MonthCellStatus {
  if (!cell) return 'normal';
  return kind === 'plan' ? cell.planStatus : cell.actualStatus;
}

function stickyBg(editable: boolean, kind: 'plan' | 'actual'): string {
  if (!editable) return 'bg-slate-100';
  return kind === 'plan' ? 'bg-sky-50' : 'bg-emerald-50';
}

export function MboPlanActualMatrixGrid({
  year,
  rows,
  canEditProject,
  progressRateByProjectId,
  onCommitText,
}: Props) {
  if (rows.length === 0) {
    return (
      <p className="border border-slate-200 bg-white px-3 py-6 text-center text-sm text-slate-500">
        {MBO_COPY.matrixEmpty}
      </p>
    );
  }

  return (
    <div className="overflow-auto border border-slate-200 bg-white" data-testid="mbo-plan-actual-matrix">
      <table className="min-w-max border-collapse text-left text-[11px] [content-visibility:auto]">
        <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          <tr>
            <th
              className={`sticky ${LEFT_TITLE} z-30 min-w-[8rem] border border-slate-200 bg-slate-50 px-1.5 py-1.5`}
            >
              {MBO_COPY.matrixColTitle}
            </th>
            <th
              className={`sticky ${LEFT_OWNER} z-30 min-w-[3.5rem] border border-slate-200 bg-slate-50 px-1.5 py-1.5`}
            >
              {MBO_COPY.matrixColOwner}
            </th>
            <th
              className={`sticky ${LEFT_KIND} z-30 min-w-[2.5rem] border border-slate-200 bg-slate-50 px-1 py-1.5`}
            >
              {MBO_COPY.matrixColKind}
            </th>
            {Array.from({ length: 11 }, (_, i) => i + 1).map((month) => (
              <th key={month} className="min-w-[5.5rem] border border-slate-200 px-1 py-1.5 text-center">
                {MBO_COPY.matrixMonth(month)}
              </th>
            ))}
            <th
              className={`sticky ${RIGHT_DEC} z-30 min-w-[5.5rem] border border-slate-200 bg-slate-50 px-1 py-1.5 text-center shadow-[-4px_0_8px_-6px_rgba(15,23,42,0.2)]`}
            >
              {MBO_COPY.matrixMonth(12)}
            </th>
            <th
              className={`sticky ${RIGHT_YEAR} z-30 min-w-[4rem] border border-slate-200 bg-slate-50 px-1 py-1.5 text-center`}
            >
              {MBO_COPY.matrixColYearFill}
            </th>
            <th
              className={`sticky ${RIGHT_ACHIEVE} z-30 min-w-[3.5rem] border border-slate-200 bg-slate-50 px-1 py-1.5 text-center`}
            >
              {MBO_COPY.matrixColAchievement}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const editable = canEditProject(row.projectId);
            const rowTint = !editable
              ? 'bg-slate-50/80 text-slate-500'
              : row.kind === 'plan'
                ? 'bg-sky-50/40'
                : 'bg-emerald-50/40';
            const stickyCellBg = stickyBg(editable, row.kind);
            const yearSummary = summarizeMatrixRowYear(row);
            const progress = progressRateByProjectId?.get(row.projectId);
            const achieveLabel =
              row.kind === 'actual' && typeof progress === 'number'
                ? `${Math.round(progress)}%`
                : '—';
            const decInPeriod = row.editableMonths.has(12);
            const decCell = row.cellsByMonth[12];

            return (
              <tr
                key={`${row.projectId}-${row.kind}`}
                className={rowTint}
                aria-readonly={!editable || undefined}
                title={!editable ? MBO_COPY.matrixReadonlyHint : undefined}
              >
                <td
                  className={`sticky ${LEFT_TITLE} z-[2] max-w-[8rem] truncate border border-slate-100 ${stickyCellBg} px-1.5 py-0.5 font-medium ${editable ? 'text-slate-800' : 'text-slate-500'}`}
                >
                  {row.showProjectMeta ? row.title : ''}
                </td>
                <td
                  className={`sticky ${LEFT_OWNER} z-[2] border border-slate-100 ${stickyCellBg} px-1.5 py-0.5 ${editable ? 'text-slate-600' : 'text-slate-400'}`}
                >
                  {row.showProjectMeta ? row.ownerName : ''}
                </td>
                <td
                  className={`sticky ${LEFT_KIND} z-[2] border border-slate-100 ${stickyCellBg} px-1 py-0.5 text-[10px] font-semibold ${editable ? 'text-slate-500' : 'text-slate-400'}`}
                >
                  {row.kind === 'plan' ? MBO_COPY.matrixRowPlan : MBO_COPY.matrixRowActual}
                </td>
                {Array.from({ length: 11 }, (_, i) => i + 1).map((month) => {
                  const inPeriod = row.editableMonths.has(month);
                  const cell = row.cellsByMonth[month];
                  return (
                    <MboPlanActualMatrixCell
                      key={`${row.projectId}-${row.kind}-${year}-${month}`}
                      editable={editable && inPeriod}
                      outOfRange={!inPeriod}
                      text={cellText(cell, row.kind)}
                      status={cellStatus(cell, row.kind)}
                      onCommitText={(value) =>
                        onCommitText({
                          projectId: row.projectId,
                          month,
                          kind: row.kind,
                          value,
                        })
                      }
                    />
                  );
                })}
                <MboPlanActualMatrixCell
                  key={`${row.projectId}-${row.kind}-${year}-12`}
                  editable={editable && decInPeriod}
                  outOfRange={!decInPeriod}
                  text={cellText(decCell, row.kind)}
                  status={cellStatus(decCell, row.kind)}
                  tdClassName={`sticky ${RIGHT_DEC} z-[2] ${stickyCellBg} shadow-[-4px_0_8px_-6px_rgba(15,23,42,0.15)]`}
                  onCommitText={(value) =>
                    onCommitText({
                      projectId: row.projectId,
                      month: 12,
                      kind: row.kind,
                      value,
                    })
                  }
                />
                <td
                  className={`sticky ${RIGHT_YEAR} z-[2] border border-slate-100 ${stickyCellBg} px-1 py-0.5 text-center tabular-nums font-semibold ${editable ? 'text-slate-700' : 'text-slate-400'}`}
                  data-testid={`mbo-matrix-year-fill-${row.projectId}-${row.kind}`}
                >
                  {yearSummary.fillLabel}
                </td>
                <td
                  className={`sticky ${RIGHT_ACHIEVE} z-[2] border border-slate-100 ${stickyCellBg} px-1 py-0.5 text-center tabular-nums font-semibold ${editable ? 'text-slate-700' : 'text-slate-400'}`}
                  data-testid={`mbo-matrix-achieve-${row.projectId}-${row.kind}`}
                >
                  {achieveLabel}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
