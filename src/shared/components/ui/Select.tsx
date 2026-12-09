import React, { forwardRef, type SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';

export type SelectSize = 'sm' | 'md' | 'lg';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Input 의 inputSize 와 같은 높이: sm 36px · md 44px · lg 48px */
  selectSize?: SelectSize;
  hasError?: boolean;
  /** false 면 래퍼가 inline-flex (내용 폭 또는 wrapperClassName 의 폭). 기본 true(w-full) */
  fullWidth?: boolean;
  /** 바깥 래퍼 클래스 (폭·여백 등 레이아웃) */
  wrapperClassName?: string;
}

const SIZE_CLASSES: Record<SelectSize, string> = {
  sm: 'min-h-[36px] h-9 text-xs pl-3 pr-8',
  md: 'min-h-[44px] h-11 text-sm pl-3.5 pr-9',
  lg: 'min-h-[48px] h-12 text-sm sm:text-base pl-4 pr-10',
};

/**
 * 스타일드 native select (docs/EP_UI_INTERACTION.md §5-3: select 라이브러리 미도입).
 * FormField 안에서 `id` 를 htmlFor 와 맞춰 쓴다. aria-invalid 는 hasError 로 설정된다.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      selectSize = 'md',
      hasError = false,
      fullWidth = true,
      wrapperClassName = '',
      className = '',
      disabled,
      children,
      ...rest
    },
    ref
  ) => (
    <div className={`relative ${fullWidth ? 'w-full' : 'inline-flex'} ${wrapperClassName}`}>
      <select
        ref={ref}
        disabled={disabled}
        aria-invalid={hasError || undefined}
        className={`w-full appearance-none bg-slate-50 border rounded-xl text-slate-900 transition-all cursor-pointer focus:bg-white focus:outline-none focus:ring-2 disabled:opacity-50 disabled:bg-slate-100 disabled:cursor-not-allowed ${
          hasError
            ? 'border-danger-300 bg-danger-50/20 focus:ring-danger-500 focus:border-danger-400'
            : 'border-slate-200 focus:ring-brand-600 focus:border-transparent'
        } ${SIZE_CLASSES[selectSize]} ${className}`}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden
        className={`pointer-events-none absolute top-1/2 -translate-y-1/2 text-slate-400 ${
          selectSize === 'sm' ? 'right-2.5 w-3.5 h-3.5' : 'right-3 w-4 h-4'
        }`}
      />
    </div>
  )
);
Select.displayName = 'Select';
