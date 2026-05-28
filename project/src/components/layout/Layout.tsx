import { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import { supabase } from '../../lib/supabase';

const PAGE_TITLES: Record<string, string> = {
  '/': 'Home',
  '/companies': 'Companies',
  '/products': 'Products',
  '/price-master': 'Price Master',
  '/new-quotation': 'New Quotation',
  '/quotations': 'Quotation History',
  '/followups': 'Follow-ups & Reminders',
  '/settings': 'Settings',
};

export default function Layout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingReminders, setPendingReminders] = useState(0);
  const location = useLocation();

  const title = PAGE_TITLES[location.pathname] || 'ChemQuote';

  useEffect(() => {
    loadPendingReminders();
  }, []);

  async function loadPendingReminders() {
    const today = new Date().toISOString().split('T')[0];
    const { count } = await supabase
      .from('reminders')
      .select('*', { count: 'exact', head: true })
      .lte('reminder_date', today)
      .is('sent_at', null);

    setPendingReminders(count || 0);
  }

  return (
    <div className="min-h-screen flex">
      <Sidebar
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        pendingReminders={pendingReminders}
      />

      {/* Main content */}
      <div className="flex-1 flex flex-col min-w-0 lg:ml-56">
        <Header
          onMenuToggle={() => setSidebarOpen(true)}
          title={title}
        />
        <main className="flex-1 overflow-y-auto">
          <div className="p-4 sm:p-6 max-w-screen-2xl mx-auto">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
