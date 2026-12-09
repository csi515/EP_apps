import React from 'react';
import { formatNumberWithCommas, parseNumberFromFormatted } from '@/utils/formatters';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';

interface CurrencyInputProps {
  id?: string;
  name?: string;
  value: number | string;
  onChange: (value: number) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  required?: boolean;
  min?: number;
  max?: number;
  showQuickButtons?: boolean;
  autoFocus?: boolean;
}

export const CurrencyInput: React.FC<CurrencyInputProps> = ({
  id,
  name,
  value,
  onChange,
  placeholder = '0',
  className = '',
  disabled = false,
  required = false,
  min = 0,
  max,
  showQuickButtons = false,
  autoFocus = false
}) => {
  const displayValue = formatNumberWithCommas(value);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawVal = e.target.value;
    const num = parseNumberFromFormatted(rawVal);
    if (max !== undefined && num > max) {
      onChange(max);
      return;
    }
    onChange(num);
  };

  const handleAddAmount = (add: number) => {
    const current = typeof value === 'number' ? value : parseNumberFromFormatted(String(value));
    const nextVal = current + add;
    if (max !== undefined && nextVal > max) {
      onChange(max);
      return;
    }
    onChange(nextVal);
  };

  return (
    <div className="w-full">
      <Input
        id={id}
        name={name}
        type="text"
        inputMode="numeric"
        pattern="[0-9,]*"
        value={displayValue}
        onChange={handleChange}
        placeholder={placeholder}
        disabled={disabled}
        required={required}
        autoFocus={autoFocus}
        leftIcon={<span className="text-xs sm:text-sm font-semibold select-none">₩</span>}
        rightIcon={<span className="text-xs select-none">원</span>}
        className={`text-sm sm:text-base font-semibold placeholder:text-slate-300 ${className}`}
      />

      {showQuickButtons && !disabled && (
        <div className="flex items-center gap-1.5 mt-1.5 overflow-x-auto py-0.5 no-scrollbar">
          <Button
            type="button"
            onClick={() => handleAddAmount(10000)}
            variant="secondary" size="sm" className="shrink-0"
          >
            +1만
          </Button>
          <Button
            type="button"
            onClick={() => handleAddAmount(50000)}
            variant="secondary" size="sm" className="shrink-0"
          >
            +5만
          </Button>
          <Button
            type="button"
            onClick={() => handleAddAmount(100000)}
            variant="secondary" size="sm" className="shrink-0"
          >
            +10만
          </Button>
          <Button
            type="button"
            onClick={() => onChange(0)}
            variant="secondary" size="sm" className="shrink-0"
          >
            초기화
          </Button>
        </div>
      )}
    </div>
  );
};
