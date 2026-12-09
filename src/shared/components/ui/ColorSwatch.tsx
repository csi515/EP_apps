import React, { forwardRef, type ButtonHTMLAttributes } from 'react';

export interface ColorSwatchProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color' | 'aria-pressed' | 'aria-label' | 'children'> {
  /** 견본 색 (데이터 값: hex·rgb 등) */
  color: string;
  selected?: boolean;
  /** 색 이름 — 스크린리더용 (필수) */
  'aria-label': string;
  /** sm 28px · md 36px */
  size?: 'sm' | 'md';
}

const SIZE = { sm: 'w-7 h-7', md: 'w-9 h-9' } as const;

/** 색 견본 선택 버튼 (팔레트에서 색 고르기). 선택 시 확대 + 진한 테두리, aria-pressed. */
export const ColorSwatch = forwardRef<HTMLButtonElement, ColorSwatchProps>(
  ({ color, selected = false, size = 'sm', className = '', style, type = 'button', title, ...rest }, ref) => (
    <button
      ref={ref}
      type={type}
      aria-pressed={selected}
      title={title ?? rest['aria-label']}
      className={`${SIZE[size]} shrink-0 rounded-xl border-2 transition-transform cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed ${
        selected ? 'scale-110 border-slate-900' : 'border-transparent hover:scale-105'
      } ${className}`}
      style={{ ...style, backgroundColor: color }}
      {...rest}
    />
  )
);
ColorSwatch.displayName = 'ColorSwatch';
