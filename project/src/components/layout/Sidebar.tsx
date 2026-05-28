import { NavLink, useLocation } from 'react-router-dom';
import {
  Building2,
  DollarSign,
  FilePlus,
  FileText,
  Bell,
  Settings,
  FlaskConical,
  X,
  LayoutGrid,
} from 'lucide-react';
import { classNames } from '../../lib/utils';

interface SidebarProps {
  open: boolean;
  onClose: () => void;
  pendingReminders?: number;
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: LayoutGrid, end: true },
  { to: '/companies', label: 'Companies', icon: Building2 },
  { to: '/price-master', label: 'Price Master', icon: DollarSign },
  { to: '/new-quotation', label: 'New Quotation', icon: FilePlus, highlight: true },
  { to: '/followups', label: 'Follow-ups', icon: Bell, badge: true },
  { to: '/quotations', label: 'Quotation History', icon: FileText },
];

export default function Sidebar({ open, onClose, pendingReminders = 0 }: SidebarProps) {
  const location = useLocation();

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={onClose} />
      )}

      <aside className={classNames(
        'fixed top-0 left-0 h-full z-40 flex flex-col bg-white border-r border-surface-200',
        'w-56 transition-transform duration-200',
        'lg:translate-x-0',
        open ? 'translate-x-0' : '-translate-x-full'
      )}>
        <div className="flex items-center gap-2 px-4 py-3.5 border-b border-surface-100">
          <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center flex-shrink-0">
            <FlaskConical className="w-[18px] h-[18px] text-white" />
          </div>
          <div className="min-w-0">
            <div className="font-semibold text-surface-900 text-sm">Life Chem</div>
            <div className="text-2xs text-surface-400 truncate">Quotation System</div>
          </div>
          <button onClick={onClose} className="ml-auto text-surface-400 hover:text-surface-600 lg:hidden">
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
          {NAV_ITEMS.map(item => {
            const Icon = item.icon;
            const isActive = item.end
              ? location.pathname === item.to
              : location.pathname.startsWith(item.to);

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={onClose}
                className={classNames(
                  'sidebar-item',
                  isActive && 'active',
                  item.highlight && !isActive && 'text-primary-600 hover:bg-primary-50'
                )}
              >
                <Icon className="w-4 h-4 flex-shrink-0" />
                <span className="flex-1 truncate">{item.label}</span>
                {item.badge && pendingReminders > 0 && (
                  <span className="bg-red-500 text-white text-2xs rounded-full px-1.5 py-0.5 font-medium min-w-[18px] text-center">
                    {pendingReminders > 99 ? '99+' : pendingReminders}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="px-2 py-2 border-t border-surface-100">
          <NavLink to="/settings" onClick={onClose} className="sidebar-item">
            <Settings className="w-4 h-4" />
            <span>Settings</span>
          </NavLink>
        </div>
      </aside>
    </>
  );
}
