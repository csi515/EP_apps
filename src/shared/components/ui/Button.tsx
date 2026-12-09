import React, { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { GHOST_TONE_CLASSES, LINK_TONE_CLASSES, OUTLINE_TONE_CLASSES, SOFT_TONE_CLASSES, SOLID_TONE_CLASSES, type UiTone } from './uiTone';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'ghost'
  | 'destructive'
  | 'success'
  /** 연한 배경 버튼 — `tone`으로 의미 색 지정 (기본 brand) */
  | 'soft'
  /** 진한 단색 — `tone`으로 의미 색 (기본 brand = primary 와 동일, neutral = 다크 slate-900) */
  | 'solid'
  /** 텍스트 링크형 — 배경 없음. 보통 `size="inline"` 과 함께 */
  | 'link';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'inline' | 'icon-xs' | 'icon-sm' | 'icon-md';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  /**
   * 의미 색 톤. `soft`·`solid`·`link`(기본 brand)와 `outline`·`ghost`(지정 시에만)에 적용된다.
   * 다른 variant 는 무시. tone 없는 outline / ghost 는 기존 그대로.
   */
  tone?: UiTone;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  children?: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white shadow-xs shadow-brand-200 focus-visible:ring-brand-600',
  secondary:
    'bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-800 focus-visible:ring-slate-400',
  outline:
    'border border-slate-200 hover:border-slate-300 hover:bg-slate-50 active:bg-slate-100 text-slate-700 bg-white shadow-2xs focus-visible:ring-brand-500',
  ghost:
    'text-slate-600 hover:text-slate-900 hover:bg-slate-100 active:bg-slate-200 focus-visible:ring-slate-400',
  destructive:
    'bg-danger-600 hover:bg-danger-700 active:bg-danger-800 text-white shadow-xs shadow-danger-200 focus-visible:ring-danger-600',
  success:
    'bg-success-600 hover:bg-success-700 active:bg-success-800 text-white shadow-xs shadow-success-200 focus-visible:ring-success-600',
  soft: SOFT_TONE_CLASSES.brand,
  solid: SOLID_TONE_CLASSES.brand,
  link: LINK_TONE_CLASSES.brand,
};

/** variant + tone → 색 클래스 (기존 variant 는 tone 없이 이전과 동일) */
export function buttonVariantClass(variant: ButtonVariant, tone?: UiTone): string {
  if (variant === 'soft') return SOFT_TONE_CLASSES[tone ?? 'brand'];
  if (variant === 'solid') return SOLID_TONE_CLASSES[tone ?? 'brand'];
  if (variant === 'link') return LINK_TONE_CLASSES[tone ?? 'brand'];
  if (variant === 'outline' && tone) return OUTLINE_TONE_CLASSES[tone];
  if (variant === 'ghost' && tone) return GHOST_TONE_CLASSES[tone];
  return VARIANT_CLASSES[variant];
}

export const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[36px] h-9 px-3 text-xs gap-1.5 rounded-xl font-semibold',
  md: 'min-h-[44px] h-11 px-4 text-sm gap-2 rounded-xl font-bold',
  lg: 'min-h-[48px] h-12 px-5 text-sm sm:text-base gap-2.5 rounded-xl font-bold',
  /** 문장 안 텍스트 버튼(link) — 높이·패딩 없음, 글자 크기는 주변을 따른다 */
  inline: 'gap-1 p-0 rounded font-semibold',
  /** 표·툴바 안 밀집 아이콘 (28px) — 데스크탑 전용 밀집 영역에서만 */
  'icon-xs': 'min-h-[28px] min-w-[28px] w-7 h-7 p-0 rounded-lg justify-center',
  'icon-sm': 'min-h-[36px] min-w-[36px] w-9 h-9 p-0 rounded-xl justify-center',
  'icon-md': 'min-h-[44px] min-w-[44px] w-11 h-11 p-0 rounded-xl justify-center',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      isLoading = false,
      tone,
      leftIcon,
      rightIcon,
      className = '',
      children,
      disabled,
      type = 'button',
      ...rest
    },
    ref
  ) => {
    const isIconOnly = size === 'icon-xs' || size === 'icon-sm' || size === 'icon-md';

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || isLoading}
        className={`inline-flex items-center justify-center transition-all select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.99] cursor-pointer ${buttonVariantClass(variant, tone)} ${BUTTON_SIZE_CLASSES[size]} ${className}`}
        {...rest}
      >
        {isLoading ? (
          <>
            <Loader2 className={`animate-spin ${size === 'sm' || size === 'icon-sm' || size === 'icon-xs' ? 'w-3.5 h-3.5' : 'w-4 h-4'}`} />
            {!isIconOnly && <span>처리 중...</span>}
          </>
        ) : (
          <>
            {leftIcon && <span className="shrink-0">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="shrink-0">{rightIcon}</span>}
          </>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';
