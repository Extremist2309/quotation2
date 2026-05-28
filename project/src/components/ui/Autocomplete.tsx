import { useState, useRef, useEffect, KeyboardEvent, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { classNames } from '../../lib/utils';

const MAX_HEIGHT = 240;

interface Option {
  value: string;
  label: string;
  sublabel?: string;
}

interface AutocompleteProps {
  value: string;
  onChange: (value: string, option?: Option) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  clearable?: boolean;
  onInputChange?: (query: string) => void;
  loading?: boolean;
}

export default function Autocomplete({
  value,
  onChange,
  options,
  placeholder = 'Search...',
  className,
  disabled,
  clearable,
  onInputChange,
  loading,
}: AutocompleteProps) {
  const [inputValue, setInputValue] = useState('');
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(0);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
    const maxH = Math.min(MAX_HEIGHT, openUp ? spaceAbove : spaceBelow);
    setMenuStyle({
      position: 'fixed',
      left: rect.left,
      width: rect.width,
      maxHeight: Math.max(120, maxH),
      zIndex: 9999,
      ...(openUp ? { bottom: window.innerHeight - rect.top + 2 } : { top: rect.bottom + 2 }),
    });
  }, []);

  const selectedOption = options.find(o => o.value === value);
  const displayValue = open ? inputValue : (selectedOption?.label || '');

  const filtered = options.filter(o =>
    !inputValue || o.label.toLowerCase().includes(inputValue.toLowerCase()) ||
    o.sublabel?.toLowerCase().includes(inputValue.toLowerCase())
  );

  useEffect(() => {
    if (!open) setInputValue('');
  }, [open]);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const handler = () => updatePosition();
    window.addEventListener('scroll', handler, true);
    window.addEventListener('resize', handler);
    return () => {
      window.removeEventListener('scroll', handler, true);
      window.removeEventListener('resize', handler);
    };
  }, [open, updatePosition, filtered.length]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const t = e.target as Node;
      if (containerRef.current?.contains(t) || listRef.current?.contains(t)) return;
      setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  function handleInputChange(v: string) {
    setInputValue(v);
    setOpen(true);
    setHighlighted(0);
    onInputChange?.(v);
  }

  function handleSelect(opt: Option) {
    onChange(opt.value, opt);
    setOpen(false);
    setInputValue('');
  }

  function handleClear(e: React.MouseEvent) {
    e.stopPropagation();
    onChange('', undefined);
    setInputValue('');
    inputRef.current?.focus();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (!open) { if (e.key === 'ArrowDown' || e.key === 'Enter') setOpen(true); return; }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlighted(h => Math.min(h + 1, filtered.length - 1));
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlighted(h => Math.max(h - 1, 0));
        break;
      case 'Enter':
        e.preventDefault();
        if (filtered[highlighted]) handleSelect(filtered[highlighted]);
        break;
      case 'Escape':
        setOpen(false);
        break;
    }
  }

  return (
    <div ref={containerRef} className={classNames('relative', className)}>
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={open ? inputValue : displayValue}
          onChange={e => handleInputChange(e.target.value)}
          onFocus={() => { setOpen(true); }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className="form-input pr-8 truncate"
          autoComplete="off"
        />
        <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
          {clearable && value && (
            <button type="button" onClick={handleClear} className="text-surface-400 hover:text-surface-600">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <ChevronDown className={classNames('w-3.5 h-3.5 text-surface-400 transition-transform', open && 'rotate-180')} />
        </div>
      </div>

      {open && typeof document !== 'undefined' && createPortal(
        <ul ref={listRef} className="searchable-dropdown-menu" style={menuStyle}>
          {loading ? (
            <li className="px-3 py-2 text-sm text-surface-400">Loading...</li>
          ) : filtered.length === 0 ? (
            <li className="px-3 py-2 text-sm text-surface-400">No results found</li>
          ) : (
            filtered.slice(0, 50).map((opt, i) => (
              <li
                key={opt.value}
                onMouseDown={e => { e.preventDefault(); handleSelect(opt); }}
                className={classNames(
                  'searchable-dropdown-item',
                  i === highlighted && 'highlighted'
                )}
                onMouseEnter={() => setHighlighted(i)}
              >
                <div>{opt.label}</div>
                {opt.sublabel && <div className="text-xs text-surface-400">{opt.sublabel}</div>}
              </li>
            ))
          )}
        </ul>,
        document.body
      )}
    </div>
  );
}
