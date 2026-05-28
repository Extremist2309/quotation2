import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FilePlus, Bell, AlertCircle, ChevronRight } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatDate } from '../lib/utils';
import { Quotation } from '../lib/types';

export default function Dashboard() {
  const [pendingReminders, setPendingReminders] = useState(0);
  const [overdueReminders, setOverdueReminders] = useState(0);
  const [recentQuotations, setRecentQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboard();
  }, []);

  async function loadDashboard() {
    const today = new Date().toISOString().split('T')[0];

    const [
      { count: overdue },
      { count: pending },
      { data: recentQ },
    ] = await Promise.all([
      supabase.from('reminders').select('*', { count: 'exact', head: true }).lt('reminder_date', today).is('sent_at', null),
      supabase.from('reminders').select('*', { count: 'exact', head: true }).eq('reminder_date', today).is('sent_at', null),
      supabase.from('quotations').select('*, company:companies(company_name)').order('created_at', { ascending: false }).limit(6),
    ]);

    setOverdueReminders(overdue || 0);
    setPendingReminders(pending || 0);
    setRecentQuotations((recentQ as Quotation[]) || []);
    setLoading(false);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-48">
        <div className="w-7 h-7 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="page-title">Home</h1>
          <p className="text-sm text-surface-500 mt-0.5">Quick access to quotations and follow-ups</p>
        </div>
        <Link to="/new-quotation" className="btn btn-primary btn-sm shrink-0">
          <FilePlus className="w-4 h-4" />
          New Quotation
        </Link>
      </div>

      {(overdueReminders > 0 || pendingReminders > 0) && (
        <div className="space-y-2">
          {overdueReminders > 0 && (
            <Link to="/followups" className="flex items-center gap-2 p-3 bg-red-50 border border-red-100 rounded-lg hover:bg-red-100/80 transition-colors">
              <AlertCircle className="w-4 h-4 text-red-500 shrink-0" />
              <span className="text-sm text-red-800 flex-1">{overdueReminders} overdue reminder{overdueReminders > 1 ? 's' : ''}</span>
              <ChevronRight className="w-4 h-4 text-red-400" />
            </Link>
          )}
          {pendingReminders > 0 && (
            <Link to="/followups" className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-100 rounded-lg hover:bg-amber-100/80 transition-colors">
              <Bell className="w-4 h-4 text-amber-500 shrink-0" />
              <span className="text-sm text-amber-800 flex-1">{pendingReminders} reminder{pendingReminders > 1 ? 's' : ''} due today</span>
              <ChevronRight className="w-4 h-4 text-amber-400" />
            </Link>
          )}
        </div>
      )}

      <div className="card overflow-hidden">
        <div className="px-4 py-2.5 border-b border-surface-100 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-surface-800">Recent Quotations</h2>
          <Link to="/quotations" className="text-xs text-primary-600 hover:underline">View all</Link>
        </div>
        <div className="sheet-scroll">
          <table className="sheet-table sheet-table-compact">
            <thead>
              <tr>
                <th>Quotation #</th>
                <th>Company</th>
                <th>Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentQuotations.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-surface-400 text-sm">
                    No quotations yet. <Link to="/new-quotation" className="text-primary-600">Create one</Link>
                  </td>
                </tr>
              ) : (
                recentQuotations.map(q => (
                  <tr key={q.id}>
                    <td>
                      <Link to={`/quotations/${q.id}`} className="font-mono text-primary-600 hover:underline">
                        {q.quotation_number}
                      </Link>
                    </td>
                    <td>{(q.company as { company_name: string } | undefined)?.company_name || '—'}</td>
                    <td className="text-surface-500">{formatDate(q.created_at)}</td>
                    <td><span className="text-xs">{q.status}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
