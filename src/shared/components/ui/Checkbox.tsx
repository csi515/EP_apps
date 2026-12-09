import React, { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { accentScope, type ModuleAccent } from './uiTone';

type ChoiceBaseProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size'> & {
  /** 모듈 액센트 색으로 칠한다 (기본 brand) */
  accent?: ModuleAccent;
  /** 보이는 라벨. 없으면 aria-label 을 꼭 넘긴다 */
  label?: ReactNode;
  /** 라벨 아래 보조 설명 (aria-describedby 로 연결) */
  description?: ReactNode;
  /** 바깥 label 래퍼 클래스 */
  wrapperClassName?: string;
};

export type CheckboxProps = ChoiceBaseProps;
export type RadioProps = ChoiceBaseProps;

const CONTROL_CLASS =
  'shrink-0 h-4 w-4 border-slate-300 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 disabled:cursor-not-allowed';
const BRAND_CONTROL = 'accent-brand-600 focus-visible:ring-brand-500';
const MODULE_CONTROL = 'accent-module-600 focus-visible:ring-module-500';

function Choice(
  type: 'checkbox' | 'radio',
  { label, description, wrapperClassName = '', className = '', id, disabled, accent, ...rest }: ChoiceBaseProps,
  ref: React.ForwardedRef<HTMLInputElement>,
  autoId: string
) {
  const inputId = id ?? autoId;
  const descId = description ? `${inputId}-desc` : undefined;
  const control = (
    <input
      ref={ref}
      id={inputId}
      type={type}
      disabled={disabled}
      aria-describedby={descId}
      {...accentScope(accent)}
      className={`${CONTROL_CLASS} ${accent ? MODULE_CONTROL : BRAND_CONTROL} ${type === 'checkbox' ? 'rounded' : 'rounded-full'} ${
        label || description ? 'mt-0.5' : ''
      } ${className}`}
      {...rest}
    />
  );
  if (!label && !description) return control;
  return (
    <label
      htmlFor={inputId}
      className={`inline-flex items-start gap-2 text-sm text-slate-700 ${
        disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
      } ${wrapperClassName}`}
    >
      {control}
      <span className="min-w-0">
        {label ? <span className="block font-medium leading-5">{label}</span> : null}
        {description ? (
          <span id={descId} className="block text-xs text-slate-500 leading-4 mt-0.5">
            {description}
          </span>
        ) : null}
      </span>
    </label>
  );
}

/** 공용 체크박스 (라벨·설명·disabled, 브랜드 accent) */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>((props, ref) => {
  const autoId = useId();
  return Choice('checkbox', props, ref, autoId);
});
Checkbox.displayName = 'Checkbox';

/** 공용 라디오 */
export const Radio = forwardRef<HTMLInputElement, RadioProps>((props, ref) => {
  const autoId = useId();
  return Choice('radio', props, ref, autoId);
});
Radio.displayName = 'Radio';

export interface RadioGroupOption<T extends string> {
  value: T;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

export interface RadioGroupProps<T extends string> {
  name: string;
  value: T;
  onChange: (value: T) => void;
  options: RadioGroupOption<T>[];
  /** 그룹 이름 (보이는 legend 가 없을 때 필수) */
  'aria-label'?: string;
  orientation?: 'vertical' | 'horizontal';
  disabled?: boolean;
  className?: string;
}

/** 라디오 묶음 (role=radiogroup) */
export function RadioGroup<T extends string>({
  name,
  value,
  onChange,
  options,
  'aria-label': ariaLabel,
  orientation = 'vertical',
  disabled = false,
  className = '',
}: RadioGroupProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`flex ${orientation === 'vertical' ? 'flex-col gap-2' : 'flex-wrap gap-x-4 gap-y-2'} ${className}`}
    >
      {options.map((opt) => (
        <Radio
          key={opt.value}
          name={name}
          value={opt.value}
          checked={value === opt.value}
          disabled={disabled || opt.disabled}
          onChange={() => onChange(opt.value)}
          label={opt.label}
          description={opt.description}
        />
      ))}
    </div>
  );
}
