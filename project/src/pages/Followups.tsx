import { useEffect, useState } from 'react';
import {
  Bell, Check, Mail, AlertCircle, Clock, Plus, Trash2
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Reminder, Quotation } from '../lib/types';
import { formatDate } from '../lib/utils';
import { buildReminderEmailBody, fetchReminderEmailData, sendReminderEmail, getReminderEmailSubject } from '../lib/reminderEmail';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import QuotationPreview from '../components/quotation/QuotationPreview';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

type Filter = 'all' | 'overdue' | 'today' | 'upcoming' | 'done';

interface ReminderWithQuotation extends Reminder {
  quotation: Quotation & { company: { company_name: string } };
}

export default function Followups() {
  const { user } = useAuth();
  const [reminders, setReminders] = useState<ReminderWithQuotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addForm, setAddForm] = useState({ quotation_id: '', reminder_date: '', notes: '' });
  const [allQuotations, setAllQuotations] = useState<Quotation[]>([]);
  const [saving, setSaving] = useState(false);
  const [markingId, setMarkingId] = useState<string | null>(null);

  const today = new Date().toISOString().split('T')[0];

  useEffect(() => {
    loadReminders();
    loadQuotations();
  }, []);

  async function loadReminders() {
    setLoading(true);
    const { data } = await supabase
      .from('reminders')
      .select('*, quotation:quotations(quotation_number, status, company:companies(company_name))')
      .order('reminder_date');

    setReminders((data as ReminderWithQuotation[]) || []);
    setLoading(false);
  }

  async function loadQuotations() {
    const { data } = await supabase.from('quotations')
      .select('*, company:companies(company_name)')
      .order('created_at', { ascending: false });
    setAllQuotations((data as Quotation[]) || []);
  }

  async function sendReminderEmail(reminder: ReminderWithQuotation) {
    setMarkingId(reminder.id);
    try {
      const emailData = await fetchReminderEmailData(reminder.quotation_id);

      if (emailData.recipientEmails.length === 0) {
        toast.error('No recipient email found for this quotation');
        return;
      }

      const result = await sendReminderEmail(emailData);
      if (!result.success) {
        toast.error(result.error || 'Failed to send reminder email');
        return;
      }

      await supabase.from('reminders').update({ sent_at: new Date().toISOString() }).eq('id', reminder.id);
      await supabase.from('quotations').update({ status: 'Follow-up Pending' }).eq('id', reminder.quotation_id);

      await supabase.from('email_logs').insert({
        quotation_id: reminder.quotation_id,
        sent_to: emailData.recipientEmails,
        subject: getReminderEmailSubject(emailData),
        body: buildReminderEmailBody(emailData),
        status: 'sent',
        created_by: user?.id,
      });

      toast.success('Email sent successfully');
      loadReminders();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to generate reminder email';
      toast.error(msg);
    } finally {
      setMarkingId(null);
    }
  }

  async function handleAdd() {
    if (!addForm.quotation_id || !addForm.reminder_date) {
      toast.error('Select quotation and reminder date');
      return;
    }
    setSaving(true);
    try {
      await supabase.from('reminders').insert({
        quotation_id: addForm.quotation_id,
        reminder_date: addForm.reminder_date,
        notes: addForm.notes,
        created_by: user?.id,
      });
      toast.success('Reminder added');
      setAddModalOpen(false);
      setAddForm({ quotation_id: '', reminder_date: '', notes: '' });
      loadReminders();
    } catch {
      toast.error('Failed to add reminder');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await supabase.from('reminders').delete().eq('id', deleteId);
      toast.success('Reminder deleted');
      setDeleteId(null);
      loadReminders();
    } catch {
      toast.error('Failed to delete');
    } finally {
      setDeleting(false);
    }
  }

  const filtered = reminders.filter(r => {
    const rd = r.reminder_date;
    switch (filter) {
      case 'overdue': return rd < today && !r.sent_at;
      case 'today': return rd === today && !r.sent_at;
      case 'upcoming': return rd > today && !r.sent_at;
      case 'done': return !!r.sent_at;
      default: return true;
    }
  });

  const counts = {
    overdue: reminders.filter(r => r.reminder_date < today && !r.sent_at).length,
    today: reminders.filter(r => r.reminder_date === today && !r.sent_at).length,
    upcoming: reminders.filter(r => r.reminder_date > today && !r.sent_at).length,
    done: reminders.filter(r => !!r.sent_at).length,
  };

  const FILTERS: { value: Filter; label: string; count?: number; color?: string }[] = [
    { value: 'all', label: 'All', count: reminders.length },
    { value: 'overdue', label: 'Overdue', count: counts.overdue, color: 'text-red-600' },
    { value: 'today', label: 'Due Today', count: counts.today, color: 'text-amber-600' },
    { value: 'upcoming', label: 'Upcoming', count: counts.upcoming, color: 'text-blue-600' },
    { value: 'done', label: 'Done', count: counts.done, color: 'text-green-600' },
  ];

  return (
    <div className="space-y-4">
      <div className="page-header">
        <div>
          <h1 className="page-title">Follow-ups &amp; Reminders</h1>
          <p className="text-sm text-surface-500 mt-0.5">Track and send follow-up reminders</p>
        </div>
        <button onClick={() => setAddModalOpen(true)} className="btn btn-primary btn-sm">
          <Plus className="w-3.5 h-3.5" />
          Add Reminder
        </button>
      </div>

      {/* Alert banners */}
      {counts.overdue > 0 && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl">
          <AlertCircle className="w-4 h-4 text-red-500 flex-shrink-0" />
          <p className="text-sm text-red-700">
            <strong>{counts.overdue} overdue</strong> reminder{counts.overdue > 1 ? 's' : ''}. Take action now.
          </p>
          <button onClick={() => setFilter('overdue')} className="ml-auto text-xs text-red-600 hover:underline">View</button>
        </div>
      )}
      {counts.today > 0 && (
        <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded-xl">
          <Bell className="w-4 h-4 text-amber-500 flex-shrink-0" />
          <p className="text-sm text-amber-700">
            <strong>{counts.today}</strong> reminder{counts.today > 1 ? 's' : ''} due today.
          </p>
          <button onClick={() => setFilter('today')} className="ml-auto text-xs text-amber-600 hover:underline">View</button>
        </div>
      )}

      {/* Filter tabs */}
      <div className="flex gap-1 flex-wrap">
        {FILTERS.map(f => (
          <button
            key={f.value}
            onClick={() => setFilter(f.value)}
            className={`btn btn-sm ${filter === f.value ? 'btn-primary' : 'btn-secondary'}`}
          >
            {f.label}
            {f.count !== undefined && (
              <span className={`ml-1 px-1.5 py-0.5 rounded-full text-2xs font-medium ${
                filter === f.value ? 'bg-white/20' : f.color || 'text-surface-500'
              }`}>
                {f.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Reminders list */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="sheet-table">
            <thead>
              <tr>
                <th>Reminder Date</th>
                <th>Quotation</th>
                <th>Company</th>
                <th>Status</th>
                <th>Notes</th>
                <th>Sent At</th>
                <th className="w-28">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="py-12 text-center text-surface-400">Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={7} className="py-12 text-center text-surface-400">
                  No reminders {filter !== 'all' ? `in "${filter}" category` : 'found'}.
                </td></tr>
              ) : filtered.map(r => {
                const isOverdue = r.reminder_date < today && !r.sent_at;
                const isToday = r.reminder_date === today && !r.sent_at;
                const q = r.quotation;

                return (
                  <tr key={r.id} className={isOverdue ? 'bg-red-50/30' : isToday ? 'bg-amber-50/30' : ''}>
                    <td>
                      <div className="flex items-center gap-1.5">
                        {isOverdue && <AlertCircle className="w-3.5 h-3.5 text-red-500" />}
                        {isToday && <Bell className="w-3.5 h-3.5 text-amber-500" />}
                        {!isOverdue && !isToday && r.sent_at && <Check className="w-3.5 h-3.5 text-green-500" />}
                        {!isOverdue && !isToday && !r.sent_at && r.reminder_date > today && <Clock className="w-3.5 h-3.5 text-blue-400" />}
                        <span className={`text-sm font-medium ${isOverdue ? 'text-red-700' : isToday ? 'text-amber-700' : 'text-surface-700'}`}>
                          {formatDate(r.reminder_date)}
                        </span>
                      </div>
                    </td>
                    <td>
                      <button
                        onClick={() => setPreviewId(r.quotation_id)}
                        className="font-mono text-xs text-primary-600 hover:underline"
                      >
                        {q?.quotation_number || '-'}
                      </button>
                    </td>
                    <td className="text-surface-700 text-sm">{q?.company?.company_name || '-'}</td>
                    <td>
                      {r.sent_at
                        ? <span className="badge badge-closed">Done</span>
                        : isOverdue
                          ? <span className="badge badge-overdue">Overdue</span>
                          : isToday
                            ? <span className="badge badge-followup">Due Today</span>
                            : <span className="badge badge-draft">Pending</span>
                      }
                    </td>
                    <td className="text-surface-500 text-sm">{r.notes || '-'}</td>
                    <td className="text-surface-400 text-xs">{r.sent_at ? formatDate(r.sent_at) : '-'}</td>
                    <td>
                      <div className="flex items-center gap-1">
                        {!r.sent_at && (
                          <button
                            onClick={() => sendReminderEmail(r)}
                            disabled={markingId === r.id}
                            className="btn btn-ghost btn-xs text-primary-600 hover:bg-primary-50"
                            title="Generate reminder email from quotation data"
                          >
                            {markingId === r.id
                              ? <span className="w-3 h-3 border border-primary-300 border-t-primary-600 rounded-full animate-spin" />
                              : <Mail className="w-3.5 h-3.5" />
                            }
                            Reminder Email
                          </button>
                        )}
                        <button onClick={() => setDeleteId(r.id)} className="p-1 text-surface-400 hover:text-red-600 rounded">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Reminder Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Reminder"
        size="sm"
        footer={
          <>
            <button onClick={() => setAddModalOpen(false)} className="btn btn-secondary btn-sm">Cancel</button>
            <button onClick={handleAdd} disabled={saving} className="btn btn-primary btn-sm">
              {saving ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : 'Add Reminder'}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="form-label">Quotation *</label>
            <select
              value={addForm.quotation_id}
              onChange={e => setAddForm(f => ({ ...f, quotation_id: e.target.value }))}
              className="form-input"
            >
              <option value="">Select quotation</option>
              {allQuotations.map(q => (
                <option key={q.id} value={q.id}>
                  {q.quotation_number} — {(q.company as { company_name: string } | undefined)?.company_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="form-label">Reminder Date *</label>
            <input
              type="date"
              value={addForm.reminder_date}
              onChange={e => setAddForm(f => ({ ...f, reminder_date: e.target.value }))}
              className="form-input"
              min={today}
            />
          </div>
          <div>
            <label className="form-label">Notes</label>
            <textarea
              value={addForm.notes}
              onChange={e => setAddForm(f => ({ ...f, notes: e.target.value }))}
              className="form-input resize-none h-16"
              placeholder="Optional notes..."
            />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Reminder"
        message="This reminder will be permanently deleted."
      />

      {previewId && (
        <QuotationPreview
          quotationId={previewId}
          onClose={() => setPreviewId(null)}
        />
      )}
    </div>
  );
}
