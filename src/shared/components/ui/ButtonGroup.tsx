import React, { type HTMLAttributes, type ReactNode } from 'react';

export interface ButtonGroupProps extends HTMLAttributes<HTMLDivElement> {
  /** 스크린리더용 묶음 이름 (예: "날짜 이동") */
  'aria-label'?: string;
  children: ReactNode;
}

/**
 * 테두리 하나로 붙은 버튼 묶음 (이전 · 오늘 · 다음 같은 툴바).
 * 안에는 Button / IconButton 을 variant="ghost" 로 넣는다 — 모서리·구분선은 묶음이 담당한다.
 */
export const ButtonGroup: React.FC<ButtonGroupProps> = ({ className = '', children, ...rest }) => (
  <div
    role="group"
    className={`inline-flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs divide-x divide-slate-200 *:rounded-none *:shadow-none ${className}`}
    {...rest}
  >
    {children}
  </div>
);
