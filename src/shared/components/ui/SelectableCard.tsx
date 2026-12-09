import React, { forwardRef, type ButtonHTMLAttributes, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import {
  CARD_SELECTED_TONE_CLASSES,
  FOCUS_RING_TONE_CLASSES,
  ROW_SELECTED_TONE_CLASSES,
  SELECTED_TONE_CLASSES,
  accentScope,
  resolveTone,
  type ModuleAccent,
  type UiTone,
} from './uiTone';

/**
 * card: 테두리 카드(선택지·옵션 카드) · row: 테두리 없는 목록 행(사이드바·검색 결과·트리, 둥근 모서리·44px)
 * · flush: 모서리·최소 높이 없는 행(구분선으로 붙은 목록·스트립 안) · plain: 모양 없음 — 안의 Card 등을 감쌀 때
 */
export type SelectableCardAppearance = 'card' | 'row' | 'flush' | 'plain';
export type SelectableCardPadding = 'none' | 'sm' | 'md' | 'lg';
/**
 * 선택 상태를 보조기술에 알리는 방식.
 * toggle: aria-pressed(켜고 끄기·필터 카드) · radio: role="radio"+aria-checked(여럿 중 하나, SelectableCardGroup 과 함께)
 * · checkbox: role="checkbox"+aria-checked(여러 개 선택) · current: aria-current="page"(내비게이션 현재 위치)
 * · none: 모양만 (강조 표시 등, 상태가 아닌 경우)
 */
export type SelectableCardSelectionMode = 'toggle' | 'radio' | 'checkbox' | 'current' | 'none';

export interface SelectableCardProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'aria-pressed' | 'aria-checked'> {
  /** 선택 상태. undefined 면 단순 누를 수 있는 카드/행(이동·열기) */
  selected?: boolean;
  /** 기본: selected 가 있으면 toggle, 없으면 none */
  selectionMode?: SelectableCardSelectionMode;
  appearance?: SelectableCardAppearance;
  /** none · sm(px-3 py-2) · md(p-3, 기본) · lg(p-4). flush·plain 은 기본 none */
  padding?: SelectableCardPadding;
  /** 선택 색 (기본 brand). 모듈 색은 tone="module" 또는 accent */
  tone?: UiTone;
  accent?: ModuleAccent;
  /** soft(연한 배경, 기본) · solid(진한 배경 + 흰 글자) */
  selectedStyle?: 'soft' | 'solid';
  /** 기본 true (w-full) */
  fullWidth?: boolean;
  children?: ReactNode;
}

const PADDING: Record<SelectableCardPadding, string> = {
  none: '',
  sm: 'px-3 py-2',
  md: 'p-3',
  lg: 'p-4',
};

const SHAPE: Record<SelectableCardAppearance, string> = {
  card: 'rounded-xl border min-h-[44px]',
  row: 'rounded-lg min-h-[44px]',
  flush: '',
  plain: 'rounded-xl',
};

const IDLE: Record<SelectableCardAppearance, string> = {
  card: 'border-slate-200 bg-white enabled:hover:border-slate-300 enabled:hover:bg-slate-50',
  row: 'enabled:hover:bg-slate-50',
  flush: 'enabled:hover:bg-slate-50',
  plain: '',
};

export function selectableCardStateClass(
  appearance: SelectableCardAppearance,
  selected: boolean,
  tone: UiTone,
  selectedStyle: 'soft' | 'solid'
): string {
  if (!selected || appearance === 'plain') return IDLE[appearance];
  if (selectedStyle === 'solid') {
    return `${appearance === 'card' ? 'border-transparent ' : ''}${SELECTED_TONE_CLASSES[tone]}`;
  }
  return appearance === 'card' ? CARD_SELECTED_TONE_CLASSES[tone] : ROW_SELECTED_TONE_CLASSES[tone];
}

function selectionAttrs(mode: SelectableCardSelectionMode, selected: boolean | undefined) {
  if (selected === undefined) return {};
  switch (mode) {
    case 'toggle':
      return { 'aria-pressed': selected };
    case 'radio':
      return { role: 'radio', 'aria-checked': selected };
    case 'checkbox':
      return { role: 'checkbox', 'aria-checked': selected };
    case 'current':
      return selected ? { 'aria-current': 'page' as const } : {};
    default:
      return {};
  }
}

/**
 * 여러 줄 내용(아이콘·제목·설명)을 가진 선택 카드 / 목록 행 (docs/EP_UI_INTERACTION.md §1).
 * native <button> 이라 Enter·Space 로 누르고 disabled 를 지원한다. 레이아웃(flex·gap·grid)은 className 으로.
 */
export const SelectableCard = forwardRef<HTMLButtonElement, SelectableCardProps>(
  (
    {
      selected,
      selectionMode,
      appearance = 'card',
      padding,
      tone: toneProp,
      accent,
      selectedStyle = 'soft',
      fullWidth = true,
      className = '',
      type = 'button',
      children,
      ...rest
    },
    ref
  ) => {
    const tone = resolveTone(toneProp, accent, 'brand') as UiTone;
    const mode = selectionMode ?? (selected === undefined ? 'none' : 'toggle');
    const pad = padding ?? (appearance === 'plain' || appearance === 'flush' ? 'none' : 'md');
    return (
      <button
        ref={ref}
        type={type}
        {...accentScope(accent)}
        {...selectionAttrs(mode, selected)}
        data-selected={selected === undefined ? undefined : selected ? 'true' : 'false'}
        className={`text-left transition-all select-none cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:opacity-50 disabled:cursor-not-allowed ${
          FOCUS_RING_TONE_CLASSES[tone]
        } ${fullWidth ? 'w-full' : ''} ${SHAPE[appearance]} ${PADDING[pad]} ${selectableCardStateClass(
          appearance,
          Boolean(selected),
          tone,
          selectedStyle
        )} ${className}`}
        {...rest}
      >
        {children}
      </button>
    );
  }
);
SelectableCard.displayName = 'SelectableCard';

export interface SelectableCardGroupProps extends HTMLAttributes<HTMLDivElement> {
  /** radiogroup: 안의 SelectableCard selectionMode="radio" 를 화살표로 이동·선택 · group: 묶음 이름만 */
  role?: 'radiogroup' | 'group' | 'list';
  'aria-label'?: string;
  children: ReactNode;
}

/** SelectableCard 묶음. radiogroup 이면 ←↑→↓ 로 이전/다음 카드로 이동하며 선택한다 (Home/End 지원). */
export const SelectableCardGroup: React.FC<SelectableCardGroupProps> = ({
  role = 'radiogroup',
  onKeyDown,
  children,
  ...rest
}) => {
  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || role !== 'radiogroup') return;
    const keys = ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft', 'Home', 'End'];
    if (!keys.includes(e.key)) return;
    const items = Array.from(
      e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')
    );
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    if (items.length === 0 || idx < 0) return;
    e.preventDefault();
    let next = idx;
    if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = items.length - 1;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = (idx + 1) % items.length;
    else next = (idx - 1 + items.length) % items.length;
    items[next].focus();
    items[next].click();
  };
  return (
    <div role={role} onKeyDown={handleKeyDown} {...rest}>
      {children}
    </div>
  );
};
