import React, { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface Props {
  title: string;
  description?: string;
  /** 헤더 우측(접기 아이콘 왼쪽) — 배지·수치 요약 */
  meta?: ReactNode;
  defaultOpen?: boolean;
  /** 상단 밀도 — MBO 등 업무 화면에서 표 가시성 확보 */
  compact?: boolean;
  children: ReactNode;
}

/** 공통 아코디언 섹션 */
export const AccordionSection: React.FC<Props> = ({
  title,
  description,
  meta,
  defaultOpen = false,
  compact = false,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className={[
        'overflow-hidden border border-slate-200 bg-white',
        compact ? 'rounded-lg' : 'rounded-2xl',
      ].join(' ')}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={[
          'flex w-full items-center justify-between gap-2 text-left hover:bg-slate-50',
          compact ? 'min-h-10 px-2.5 py-1.5' : 'min-h-[44px] gap-3 px-4 py-3',
        ].join(' ')}
        aria-expanded={open}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <p className={compact ? 'text-sm font-semibold text-slate-900' : 'text-sm font-bold text-slate-900'}>
              {title}
            </p>
            {meta ? <div className="flex flex-wrap items-center gap-1.5">{meta}</div> : null}
          </div>
          {description ? (
            <p
              className={[
                'line-clamp-2 text-[11px] text-slate-500',
                compact ? 'mt-0' : 'mt-0.5',
              ].join(' ')}
            >
              {description}
            </p>
          ) : null}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open ? <div className="border-t border-slate-100">{children}</div> : null}
    </div>
  );
};
