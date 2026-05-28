import { Menu, LogOut, User } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useState, useRef, useEffect } from 'react';
import toast from 'react-hot-toast';

interface HeaderProps {
  onMenuToggle: () => void;
  title: string;
}

export default function Header({ onMenuToggle, title }: HeaderProps) {
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  async function handleSignOut() {
    await signOut();
    toast.success('Signed out');
  }

  return (
    <header className="h-14 flex items-center justify-between px-4 bg-white border-b border-surface-200 sticky top-0 z-20">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuToggle}
          className="p-1.5 rounded-lg text-surface-500 hover:bg-surface-100 lg:hidden"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="text-base font-semibold text-surface-900 hidden sm:block">{title}</h1>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-surface-100 transition-colors"
          >
            <div className="w-7 h-7 bg-primary-100 rounded-full flex items-center justify-center">
              <User className="w-3.5 h-3.5 text-primary-600" />
            </div>
            <span className="text-sm text-surface-600 hidden sm:block max-w-32 truncate">
              {user?.email}
            </span>
          </button>

          {menuOpen && (
            <div className="dropdown-menu right-0 top-10">
              <div className="px-3 py-2 border-b border-surface-100">
                <p className="text-xs text-surface-500">Signed in as</p>
                <p className="text-sm font-medium text-surface-800 truncate max-w-48">{user?.email}</p>
              </div>
              <button onClick={handleSignOut} className="dropdown-item text-red-600 hover:bg-red-50">
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
