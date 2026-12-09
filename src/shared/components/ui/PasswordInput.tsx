import React, { forwardRef, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Input, type InputProps } from './Input';
import { IconButton } from './IconButton';

export interface PasswordInputProps extends Omit<InputProps, 'type' | 'rightIcon' | 'rightSlot' | 'onClear'> {
  /** 보이기 상태(제어형). 없으면 내부 상태 */
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
}

/** 비밀번호 입력 + 보기/숨기기 버튼 (Input rightSlot). */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  ({ visible: visibleProp, onVisibleChange, disabled, ...rest }, ref) => {
    const [innerVisible, setInnerVisible] = useState(false);
    const visible = visibleProp ?? innerVisible;
    const toggle = () => {
      const next = !visible;
      if (visibleProp === undefined) setInnerVisible(next);
      onVisibleChange?.(next);
    };
    return (
      <Input
        ref={ref}
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        rightSlot={
          <IconButton
            size="xs"
            disabled={disabled}
            onClick={toggle}
            aria-pressed={visible}
            icon={visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            aria-label={visible ? '비밀번호 숨기기' : '비밀번호 보기'}
          />
        }
        {...rest}
      />
    );
  }
);
PasswordInput.displayName = 'PasswordInput';
