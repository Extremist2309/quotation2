import { KeyboardEvent, forwardRef } from 'react';
import { classNames } from '../../lib/utils';

interface NumericInputProps {
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  allowDecimal?: boolean;
  min?: number;
}

/** Spreadsheet-style numeric input: no spinners, no negatives, blank by default */
const NumericInput = forwardRef<HTMLInputElement, NumericInputProps>(function NumericInput(
  { value, onChange, onEnter, placeholder = '', className, disabled, allowDecimal = true, min = 0 },
  ref
) {
  function sanitize(raw: string): string {
    let v = raw.replace(/[^\d.]/g, '');
    if (!allowDecimal) v = v.replace(/\./g, '');
    const parts = v.split('.');
    if (parts.length > 2) v = `${parts[0]}.${parts.slice(1).join('')}`;
    if (v.startsWith('-')) v = v.replace(/-/g, '');
    return v;
  }

  function handleChange(raw: string) {
    const v = sanitize(raw);
    if (v === '' || v === '.') {
      onChange(v === '.' && allowDecimal ? '0.' : '');
      return;
    }
    const num = parseFloat(v);
    if (!isNaN(num) && num < min) return;
    onChange(v);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      onEnter?.();
    }
    if (e.key === '-' || e.key === 'e' || e.key === 'E') {
      e.preventDefault();
    }
  }

  return (
    <input
      ref={ref}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      value={value}
      onChange={e => handleChange(e.target.value)}
      onKeyDown={handleKeyDown}
      placeholder={placeholder}
      disabled={disabled}
      className={classNames('numeric-input', className)}
    />
  );
});

export default NumericInput;
