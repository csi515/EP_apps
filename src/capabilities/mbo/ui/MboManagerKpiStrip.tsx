import React from 'react';
import type { ManagerKpiModel } from '../domain/mboManagerDashboardEngine';
import { MBO_COPY } from './mboUiCopy';

type Props = {
  kpis: ManagerKpiModel;
  managerMode: boolean;
  /** 내 목표 보기일 때 팀 평균 대신 내 평균 진척 표시 */
  scopeMine?: boolean;
  mineAvg?: number;
};

/** 관리자용 요약 — 보기 범위에 따라 팀/내 진척 */
export function MboManagerKpiStrip({ kpis, managerMode, scopeMine = false, mineAvg = 0 }: Props) {
  if (!managerMode) return null;

  const label = scopeMine ? MBO_COPY.hubMineAvg : MBO_COPY.kpiTeamAvg;
  const value = scopeMine ? mineAvg : kpis.teamAverageProgress;

  return (
    <div
      className="flex flex-wrap items-stretch gap-x-4 gap-y-2 border-y border-slate-200 py-2.5"
      data-testid="mbo-manager-kpi"
      aria-label={scopeMine ? MBO_COPY.tabMine : MBO_COPY.tabTeam}
    >
      <div className="flex min-w-[7.5rem] flex-1 items-baseline gap-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-500">{label}</p>
          <p className="text-lg font-semibold tabular-nums text-slate-900">{value}%</p>
        </div>
      </div>
    </div>
  );
}
