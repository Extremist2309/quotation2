import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Mail, ChevronDown } from 'lucide-react';
import { CompanyEmail } from '../../lib/types';

interface EmailMultiSelectProps {
  emails: CompanyEmail[];
  selected: string[];
  onToggle: (email: string) => void;
  onSelectAll: () => void;
  onClearAll: () => void;
  disabled?: boolean;
  rowId: string;
}

const MAX_HEIGHT = 220;

export default function EmailMultiSelect({
  emails,
  selected,
  onToggle,
  onSelectAll,
  onClearAll,
  disabled,
  rowId,
}: EmailMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom - 8;
    const spaceAbove = rect.top - 8;
    const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
    const maxH = Math.min(MAX_HEIGHT, openUp ? spaceAbove : spaceBelow);

    setMenuStyle({
      position: 'fixed',
      left: rect.left,
      width: Math.max(rect.width, 260),
      maxHeight: Math.max(100, maxH),
      zIndex: 9999,
      ...(openUp ? { bottom: window.innerHeight - rect.top + 2 } : { top: rect.bottom + 2 }),
    });
  }, []);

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
  }, [open, updatePosition]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      const t = e.target as Node;
      if (triggerRef.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    }
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const panel = open && emails.length > 0 && (
    <div ref={panelRef} className="email-dropdown-panel" style={menuStyle}>
      <div className="px-3 py-1.5 border-b border-surface-100 sticky top-0 bg-white">
        <p className="text-xs font-medium text-surface-600">Select recipients</p>
      </div>
      {emails.map(email => (
        <label key={email.id} className="flex items-center gap-2 px-3 py-2 cursor-pointer hover:bg-surface-50">
          <input
            type="checkbox"
            checked={selected.includes(email.email)}
            onChange={() => onToggle(email.email)}
            className="rounded border-surface-300 text-primary-600"
          />
          <div className="min-w-0 flex-1">
            <div className="text-xs text-surface-700 truncate">{email.email}</div>
            {email.label && <div className="text-2xs text-surface-400">{email.label}</div>}
          </div>
          {email.is_primary && <span className="text-2xs text-primary-500 shrink-0">Primary</span>}
        </label>
      ))}
      <div className="px-3 py-1.5 border-t border-surface-100 flex gap-2 sticky bottom-0 bg-white">
        <button type="button" onMouseDown={e => { e.preventDefault(); onSelectAll(); }} className="text-2xs text-primary-600 hover:underline">All</button>
        <button type="button" onMouseDown={e => { e.preventDefault(); onClearAll(); }} className="text-2xs text-surface-400 hover:underline">None</button>
      </div>
    </div>
  );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        data-row-id={rowId}
        data-field="email"
        onClick={() => !disabled && setOpen(o => !o)}
        disabled={disabled}
        className="flex items-center gap-1 text-xs text-surface-600 hover:text-primary-600 w-full text-left px-1 py-0.5 rounded"
      >
        <Mail className="w-3 h-3 shrink-0" />
        <span className="truncate">
          {selected.length > 0
            ? `${selected.length} email${selected.length > 1 ? 's' : ''}`
            : disabled ? '—' : 'Select emails'}
        </span>
        {!disabled && <ChevronDown className={`w-3 h-3 ml-auto shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />}
      </button>
      {typeof document !== 'undefined' && createPortal(panel, document.body)}
    </>
  );
}
