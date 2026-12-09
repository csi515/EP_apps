import React, { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import {
  PILL_SELECTED_TONE_CLASSES,
  SELECTED_TONE_CLASSES,
  UNDERLINE_SELECTED_TONE_CLASSES,
  accentScope,
  resolveTone,
  type ModuleAccent,
  type UiTone,
} from './uiTone';

export type ToggleButtonAppearance = 'chip' | 'segment' | 'pill' | 'underline' | 'circle';
export type ToggleButtonSize = 'sm' | 'md';

export interface ToggleButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-pressed'> {
  /** 선택 상태. role="tab" 이면 aria-selected, 아니면 aria-pressed 로 노출 */
  selected: boolean;
  /**
   * chip: 떨어진 필터 칩(FilterTabs 모양) · segment: ToggleGroup 안 세그먼트(SegmentedControl 모양)
   * · pill: 회색 트랙(bg-slate-100) 위 흰 알약 · underline: 밑줄 탭
   * · circle: 원형(요일·짧은 글자 토글, 44px 정사각)
   */
  appearance?: ToggleButtonAppearance;
  /** sm 36px · md 44px(기본) */
  size?: ToggleButtonSize;
  /** 선택 시 색 (기본 brand) */
  tone?: UiTone;
  /** 모듈 액센트 팔레트 직접 지정 (tone 기본값 module) */
  accent?: ModuleAccent;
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
  pill: 'text-slate-600 hover:text-slate-900',
  underline: 'text-slate-500 hover:text-slate-900 border-transparent',
  circle: 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
};

const SHAPE: Record<ToggleButtonAppearance, string> = {
  chip: 'rounded-xl',
  segment: 'rounded-lg',
  pill: 'rounded-lg',
  underline: 'rounded-none border-b-2 -mb-px',
  circle: 'rounded-full border',
};

const CIRCLE_SIZE: Record<ToggleButtonSize, string> = {
  sm: 'h-9 w-9 min-h-[36px] min-w-[36px] text-xs',
  md: 'h-11 w-11 min-h-[44px] min-w-[44px] text-sm',
};

function selectedClass(appearance: ToggleButtonAppearance, tone: UiTone): string {
  if (appearance === 'circle') return `border-transparent ${SELECTED_TONE_CLASSES[tone]}`;
  if (appearance === 'pill') return PILL_SELECTED_TONE_CLASSES[tone];
  if (appearance === 'underline') return UNDERLINE_SELECTED_TONE_CLASSES[tone];
  return SELECTED_TONE_CLASSES[tone];
}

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
      tone: toneProp,
      accent,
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
    const tone = resolveTone(toneProp, accent, 'brand') as UiTone;
    const stateAttrs = role === 'tab' ? { 'aria-selected': selected } : { 'aria-pressed': selected };
    return (
      <button
        ref={ref}
        type={type}
        role={role}
        {...accentScope(accent)}
        {...stateAttrs}
        data-selected={selected ? 'true' : 'false'}
        className={`inline-flex items-center justify-center gap-1.5 font-bold whitespace-nowrap transition-all active:scale-[0.98] select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 disabled:opacity-50 disabled:pointer-events-none cursor-pointer ${
          SHAPE[appearance]
        } ${appearance === 'circle' ? CIRCLE_SIZE[size] : SIZE[size]} ${selected ? selectedClass(appearance, tone) : UNSELECTED[appearance]} ${className}`}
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
  /** segment: 테두리 있는 묶음(SegmentedControl 모양) · chip: 간격만 둔 칩 묶음 · pill: 회색 트랙 · underline: 밑줄 탭 줄 */
  appearance?: ToggleButtonAppearance;
  /** 탭 전환이면 'tablist', 그 외 필터·모드는 'group'(기본) */
  role?: 'group' | 'tablist' | 'toolbar';
  fullWidth?: boolean;
  children: ReactNode;
}

const GROUP_CLASSES: Record<ToggleButtonAppearance, (fullWidth: boolean) => string> = {
  segment: (fw) => `${fw ? 'flex w-full' : 'inline-flex'} rounded-xl border border-slate-200 p-1 bg-white gap-0.5`,
  pill: (fw) => `${fw ? 'flex w-full' : 'inline-flex'} rounded-xl bg-slate-100 p-1 gap-0.5`,
  underline: () => 'flex gap-1 border-b border-slate-200',
  chip: () => 'flex flex-wrap gap-2',
  circle: () => 'flex flex-wrap gap-2',
};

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
    className={`${GROUP_CLASSES[appearance](fullWidth)} ${className}`}
    {...rest}
  >
    {children}
  </div>
);
