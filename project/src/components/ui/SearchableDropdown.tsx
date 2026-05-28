import { useState, useRef, useEffect, KeyboardEvent, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, X } from 'lucide-react';
import { classNames } from '../../lib/utils';

export interface DropdownOption {
  value: string;
  label: string;
  sublabel?: string;
  meta?: string;
}

interface SearchableDropdownProps {
  value: string;
  displayValue?: string;
  onChange: (value: string, option?: DropdownOption) => void;
  options: DropdownOption[];
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  disabled?: boolean;
  clearable?: boolean;
  onQueryChange?: (query: string) => void;
  loading?: boolean;
  emptyMessage?: string;
  /** When true, show search query even when value is set */
  searchWhileSelected?: boolean;
}

const MAX_HEIGHT = 240;
const VIEWPORT_PADDING = 8;

export default function SearchableDropdown({
  value,
  displayValue,
  onChange,
  options,
  placeholder = 'Search...',
  className,
  inputClassName = 'cell-input',
  disabled,
  clearable,
  onQueryChange,
  loading,
  emptyMessage = 'No results found',
  searchWhileSelected = false,
}: SearchableDropdownProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlighted, setHighlighted] = useState(0);
  const [placement, setPlacement] = useState<'bottom' | 'top'>('bottom');
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});

  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const selected = options.find(o => o.value === value);
  const showQuery = open || (searchWhileSelected && !value);
  const inputDisplay = showQuery ? query : (displayValue ?? selected?.label ?? '');

  const filtered = options.filter(o => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      o.label.toLowerCase().includes(q) ||
      o.sublabel?.toLowerCase().includes(q) ||
      o.meta?.toLowerCase().includes(q)
    );
  });

  const updatePosition = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_PADDING;
    const spaceAbove = rect.top - VIEWPORT_PADDING;
    const openUp = spaceBelow < Math.min(MAX_HEIGHT, 160) && spaceAbove > spaceBelow;

    setPlacement(openUp ? 'top' : 'bottom');
    const maxH = Math.min(MAX_HEIGHT, openUp ? spaceAbove : spaceBelow);

    setMenuStyle({
      position: 'fixed',
      left: rect.left,
      width: rect.width,
      maxHeight: Math.max(120, maxH),
      zIndex: 9999,
      ...(openUp
        ? { bottom: window.innerHeight - rect.top + 2 }
        : { top: rect.bottom + 2 }),
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();
    const onScroll = () => updatePosition();
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onScroll);
    };
  }, [open, updatePosition, filtered.length]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setHighlighted(0);
    }
  }, [open]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (containerRef.current?.contains(target)) return;
      if (listRef.current?.contains(target)) return;
      setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const item = listRef.current.children[highlighted] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  }, [highlighted, open]);

  function handleSelect(opt: DropdownOption) {
    onChange(opt.value, opt);
    setOpen(false);
    setQuery('');
  }

  function handleClear(e: React.MouseEvent) {
    e.stopPropagation();
    onChange('', undefined);
    setQuery('');
    inputRef.current?.focus();
  }

  function handleKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Tab') {
      setOpen(false);
      return;
    }
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlighted(h => Math.min(h + 1, Math.max(0, filtered.length - 1)));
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
        e.preventDefault();
        setOpen(false);
        break;
    }
  }

  const menu = open && (
    <ul
      ref={listRef}
      className="searchable-dropdown-menu"
      style={menuStyle}
      role="listbox"
    >
      {loading ? (
        <li className="px-3 py-2 text-sm text-surface-400">Loading...</li>
      ) : filtered.length === 0 ? (
        <li className="px-3 py-2 text-sm text-surface-400">{emptyMessage}</li>
      ) : (
        filtered.slice(0, 80).map((opt, i) => (
          <li
            key={opt.value}
            role="option"
            aria-selected={i === highlighted}
            onMouseDown={e => { e.preventDefault(); handleSelect(opt); }}
            onMouseEnter={() => setHighlighted(i)}
            className={classNames(
              'searchable-dropdown-item',
              i === highlighted && 'highlighted'
            )}
          >
            <div className="font-medium truncate">{opt.label}</div>
            {(opt.sublabel || opt.meta) && (
              <div className="text-xs text-surface-400 truncate">
                {[opt.sublabel, opt.meta].filter(Boolean).join(' · ')}
              </div>
            )}
          </li>
        ))
      )}
    </ul>
  );

  return (
    <div ref={containerRef} className={classNames('relative', className)}>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          value={inputDisplay}
          onChange={e => {
            const v = e.target.value;
            setQuery(v);
            setOpen(true);
            setHighlighted(0);
            onQueryChange?.(v);
            if (value && !searchWhileSelected) onChange('', undefined);
          }}
          onFocus={() => { setOpen(true); updatePosition(); }}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          className={classNames(inputClassName, 'pr-6')}
          autoComplete="off"
          data-dropdown-placement={placement}
        />
        <div className="absolute right-0.5 top-1/2 -translate-y-1/2 flex items-center pointer-events-none">
          {clearable && value && (
            <button
              type="button"
              tabIndex={-1}
              onMouseDown={e => { e.preventDefault(); handleClear(e); }}
              className="pointer-events-auto p-0.5 text-surface-400 hover:text-surface-600 mr-0.5"
            >
              <X className="w-3 h-3" />
            </button>
          )}
          <ChevronDown className={classNames('w-3 h-3 text-surface-400 transition-transform', open && 'rotate-180')} />
        </div>
      </div>
      {typeof document !== 'undefined' && createPortal(menu, document.body)}
    </div>
  );
}
