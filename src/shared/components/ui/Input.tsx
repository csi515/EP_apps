import React, { forwardRef, type InputHTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
  /** 오른쪽 안쪽의 클릭 가능한 요소(비밀번호 보기 버튼 등). rightIcon 과 달리 pointer-events 가 살아 있다 */
  rightSlot?: ReactNode;
  /** 값이 바뀐 셀 등 강조 (warning 테두리·배경) */
  highlight?: boolean;
  hasError?: boolean;
  onClear?: () => void;
  /** xs 28px(표 셀·행 안 밀집 숫자) · sm 36px · md 44px(기본) · lg 48px */
  inputSize?: 'xs' | 'sm' | 'md' | 'lg';
  /** false 면 래퍼가 w-full 이 아니다 (wrapperClassName 의 폭을 따른다). 기본 true */
  fullWidth?: boolean;
  /** 바깥 래퍼 클래스 (폭·flex-1·여백 등 레이아웃) */
  wrapperClassName?: string;
}

const SIZE_CLASSES = {
  xs: 'min-h-[28px] h-7 text-xs px-2 rounded-lg',
  sm: 'min-h-[36px] h-9 text-xs px-3 rounded-xl',
  md: 'min-h-[44px] h-11 text-sm px-3.5 rounded-xl',
  lg: 'min-h-[48px] h-12 text-sm sm:text-base px-4 rounded-xl',
};

export const Input = forwardRef<HTMLInputElement, InputProps>(
  (
    {
      leftIcon,
      rightIcon,
      rightSlot,
      highlight = false,
      hasError = false,
      onClear,
      inputSize = 'md',
      fullWidth = true,
      wrapperClassName = '',
      className = '',
      value,
      disabled,
      ...rest
    },
    ref
  ) => {
    const showClear = Boolean(onClear && value && !disabled);

    return (
      <div className={['relative flex items-center', fullWidth ? 'w-full' : '', wrapperClassName].filter(Boolean).join(' ')}>
        {leftIcon && (
          <div className="absolute left-3.5 flex items-center pointer-events-none text-slate-400">
            {leftIcon}
          </div>
        )}

        <input
          ref={ref}
          value={value}
          disabled={disabled}
          className={`w-full border placeholder:text-slate-400 transition-all focus:bg-white focus:outline-none focus:ring-2 disabled:opacity-50 disabled:bg-slate-100 disabled:pointer-events-none ${
            leftIcon ? 'pl-10' : ''
          } ${rightIcon || showClear || rightSlot ? 'pr-10' : ''} ${
            hasError
              ? 'bg-slate-50 text-slate-900 border-rose-300 bg-rose-50/20 focus:ring-rose-500 focus:border-rose-400'
              : highlight
                ? 'border-warning-400 bg-warning-50 text-warning-900 font-bold focus:ring-warning-500 focus:border-transparent'
                : 'bg-slate-50 text-slate-900 border-slate-200 focus:ring-indigo-600 focus:border-transparent'
          } ${SIZE_CLASSES[inputSize]} ${className}`}
          {...rest}
        />

        {rightSlot ? (
          <div className="absolute right-2 flex items-center">{rightSlot}</div>
        ) : showClear ? (
          <button
            type="button"
            onClick={onClear}
            className="absolute right-3 p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
            aria-label="입력 내용 지우기"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        ) : rightIcon ? (
          <div className="absolute right-3.5 flex items-center pointer-events-none text-slate-400">
            {rightIcon}
          </div>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';
