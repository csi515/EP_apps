import React, { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { SELECTED_TONE_CLASSES, type UiTone } from './uiTone';

export type ToggleButtonAppearance = 'chip' | 'segment';
export type ToggleButtonSize = 'sm' | 'md';

export interface ToggleButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-pressed'> {
  /** 선택 상태. role="tab" 이면 aria-selected, 아니면 aria-pressed 로 노출 */
  selected: boolean;
  /** chip: 떨어진 필터 칩(FilterTabs 모양) · segment: ToggleGroup 안 세그먼트(SegmentedControl 모양) */
  appearance?: ToggleButtonAppearance;
  /** sm 36px · md 44px(기본) */
  size?: ToggleButtonSize;
  /** 선택 시 색 (기본 brand) */
  tone?: UiTone;
  leftIcon?: ReactNode;
  /** 라벨 옆 개수 */
  count?: number;
}

const SIZE: Record<ToggleButtonSize, string> = {
  sm: 'min-h-[36px] h-9 px-3 text-xs',
  md: 'min-h-[44px] px-3.5 py-1.5 text-xs',
};

const UNSELECTED: Record<ToggleButtonAppearance, string> = {
  chip: 'bg-slate-100 text-slate-600 hover:bg-slate-200/80',
  segment: 'text-slate-600 hover:text-slate-900 hover:bg-slate-50',
};

/**
 * 탭·필터·모드 전환용 토글 버튼 (docs/EP_UI_INTERACTION.md §1 탭/모드).
 * 고정 옵션 목록이면 SegmentedControl / FilterTabs 를, 아이콘·개수 등 자유 내용이면 이 컴포넌트를 쓴다.
 */
export const ToggleButton = forwardRef<HTMLButtonElement, ToggleButtonProps>(
  (
    {
      selected,
      appearance = 'chip',
      size = 'md',
      tone = 'brand',
      leftIcon,
      count,
      className = '',
      children,
      role,
      type = 'button',
      ...rest
    },
    ref
  ) => {
    const stateAttrs = role === 'tab' ? { 'aria-selected': selected } : { 'aria-pressed': selected };
    return (
      <button
        ref={ref}
        type={type}
        role={role}
        {...stateAttrs}
        data-selected={selected ? 'true' : 'false'}
        className={`inline-flex items-center justify-center gap-1.5 font-bold whitespace-nowrap transition-all active:scale-[0.98] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${
          appearance === 'segment' ? 'rounded-lg' : 'rounded-xl'
        } ${SIZE[size]} ${selected ? SELECTED_TONE_CLASSES[tone] : UNSELECTED[appearance]} ${className}`}
        {...rest}
      >
        {leftIcon ? <span className="shrink-0" aria-hidden>{leftIcon}</span> : null}
        {children}
        {count !== undefined ? <span className="opacity-80">({count})</span> : null}
      </button>
    );
  }
);
ToggleButton.displayName = 'ToggleButton';

export interface ToggleGroupProps extends React.HTMLAttributes<HTMLDivElement> {
  /** segment: 테두리 있는 묶음(SegmentedControl 모양) · chip: 간격만 둔 칩 묶음 */
  appearance?: ToggleButtonAppearance;
  /** 탭 전환이면 'tablist', 그 외 필터·모드는 'group'(기본) */
  role?: 'group' | 'tablist' | 'toolbar';
  fullWidth?: boolean;
  children: ReactNode;
}

export const ToggleGroup: React.FC<ToggleGroupProps> = ({
  appearance = 'segment',
  role = 'group',
  fullWidth = false,
  className = '',
  children,
  ...rest
}) => (
  <div
    role={role}
    className={`${
      appearance === 'segment'
        ? `${fullWidth ? 'flex w-full' : 'inline-flex'} rounded-xl border border-slate-200 p-1 bg-white gap-0.5`
        : 'flex flex-wrap gap-2'
    } ${className}`}
    {...rest}
  >
    {children}
  </div>
);
