import React, { forwardRef } from 'react';
import { Button, type ButtonProps } from './Button';

export type IconButtonSize = 'xs' | 'sm' | 'md';

export interface IconButtonProps
  extends Omit<ButtonProps, 'size' | 'leftIcon' | 'rightIcon' | 'children' | 'aria-label'> {
  /** 아이콘만 있는 버튼은 스크린리더용 이름이 필수 */
  'aria-label': string;
  /** lucide 아이콘 등 (aria-hidden 처리됨) */
  icon: React.ReactNode;
  /** xs 28px(표·툴바 밀집) · sm 36px · md 44px(기본, 터치 타깃) */
  size?: IconButtonSize;
}

const SIZE_MAP = { xs: 'icon-xs', sm: 'icon-sm', md: 'icon-md' } as const;

/** 아이콘 전용 버튼. 기본 variant 는 ghost. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  ({ icon, size = 'md', variant = 'ghost', title, ...rest }, ref) => (
    <Button ref={ref} variant={variant} size={SIZE_MAP[size]} title={title ?? rest['aria-label']} {...rest}>
      <span aria-hidden className="inline-flex">
        {icon}
      </span>
    </Button>
  )
);
IconButton.displayName = 'IconButton';
