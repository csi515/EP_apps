import React from 'react';
import { MBO_COPY } from './mboUiCopy';

type Props = {
  hubSummary: { mineCount: number; mineAvg: number; missingMonthly: number };
};

export function MboHubSummaryCards({ hubSummary }: Props) {
  return (
    <div
      className="grid grid-cols-2 gap-4 border-y border-slate-200 py-3 sm:gap-6"
      data-testid="mbo-hub-summary"
    >
      {[
        { label: MBO_COPY.hubMineCount, value: hubSummary.mineCount },
        { label: MBO_COPY.hubMineAvg, value: `${hubSummary.mineAvg}%` },
      ].map((item) => (
        <div
          key={item.label}
          className="min-w-0 rounded-lg border border-slate-100 bg-slate-50/80 px-4 py-3 text-center"
        >
          <p className="text-[11px] font-semibold text-slate-500">{item.label}</p>
          <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{item.value}</p>
        </div>
      ))}
    </div>
  );
}
