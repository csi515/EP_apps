import React, { type HTMLAttributes, type ReactNode } from 'react';
import { X } from 'lucide-react';

export type BadgeVariant =
  | 'brand'
  | 'neutral'
  | 'success'
  | 'warning'
  | 'danger'
  | 'info'
  | 'outline';

export type BadgeSize = 'sm' | 'md';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  size?: BadgeSize;
  pill?: boolean;
  icon?: ReactNode;
  /** 있으면 끝에 × 제거 버튼 (태그 칩) */
  onRemove?: () => void;
  /** 제거 버튼 스크린리더 이름 (기본 "<내용> 제거") */
  removeLabel?: string;
  children: ReactNode;
}

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  brand: 'bg-brand-50 text-brand-700 border-brand-200/80',
  neutral: 'bg-slate-100 text-slate-700 border-slate-200/80',
  success: 'bg-success-50 text-success-700 border-success-200/80',
  warning: 'bg-warning-50 text-warning-700 border-warning-200/80',
  danger: 'bg-danger-50 text-danger-700 border-danger-200/80',
  info: 'bg-info-50 text-info-700 border-info-200/80',
  outline: 'bg-white text-slate-600 border-slate-200',
};

const BADGE_SIZES: Record<BadgeSize, string> = {
  sm: 'text-xs px-2 py-0.5 gap-1',
  md: 'text-xs px-2.5 py-1 gap-1.5',
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  size = 'sm',
  pill = false,
  icon,
  onRemove,
  removeLabel,
  className = '',
  children,
  ...rest
}) => {
  const radiusClass = pill ? 'rounded-full' : size === 'sm' ? 'rounded-md' : 'rounded-lg';

  return (
    <span
      className={`inline-flex items-center border font-semibold tracking-tight transition-colors ${BADGE_VARIANTS[variant]} ${BADGE_SIZES[size]} ${radiusClass} ${className}`}
      {...rest}
    >
      {icon && <span className="shrink-0">{icon}</span>}
      <span>{children}</span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={removeLabel ?? (typeof children === 'string' ? `${children} 제거` : '제거')}
          className="-mr-1 inline-flex h-4 w-4 items-center justify-center rounded opacity-70 hover:opacity-100 hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-current cursor-pointer"
        >
          <X className="w-3 h-3" aria-hidden />
        </button>
      ) : null}
    </span>
  );
};
