import { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  Search, Eye, Copy, Trash2, Download, Filter,
  FileText, Mail, Bell, ArrowUpDown, Send
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Quotation, QuotationItem, Reminder } from '../lib/types';
import { formatDate, statusBadgeClass, formatCurrency } from '../lib/utils';
import QuotationPreview from '../components/quotation/QuotationPreview';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { fetchReminderEmailData, sendReminderEmail, getReminderEmailSubject, buildReminderEmailBody } from '../lib/reminderEmail';
import { useAuth } from '../contexts/AuthContext';
import toast from 'react-hot-toast';

interface FlatHistoryRow {
  item_id: string;
  quotation_id: string;
  quotation_number: string;
  company_name: string;
  quotation_date: string;
  product_name: string;
  cas_number: string;
  quantity: number;
  unit: string;
  rate: number;
  total: number;
  status: string;
  reminder_sent_date: string | null;
}

type SortKey = keyof FlatHistoryRow;
type SortDir = 'asc' | 'desc';

export default function QuotationHistory() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [rows, setRows] = useState<FlatHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [previewId, setPreviewId] = useState<string | null>(id || null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('quotation_date');
  const [sortDir, setSortDir] = useState<SortDir>('desc');
  const [sendingId, setSendingId] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('quotations')
      .select(`
        id, quotation_number, status, created_at,
        company:companies(company_name),
        quotation_items(id, product_name, cas_number, quantity, unit, rate, total),
        reminders(sent_at)
      `)
      .order('created_at', { ascending: false });

    const flat: FlatHistoryRow[] = [];
    for (const q of (data || []) as (Quotation & {
      quotation_items: QuotationItem[];
      reminders: Reminder[];
      company?: { company_name: string };
    })[]) {
      const reminderSent = (q.reminders || [])
        .filter(r => r.sent_at)
        .map(r => r.sent_at as string)
        .sort()
        .pop() || null;

      const items = q.quotation_items || [];
      if (items.length === 0) {
        flat.push({
          item_id: `${q.id}-empty`,
          quotation_id: q.id,
          quotation_number: q.quotation_number,
          company_name: q.company?.company_name || '—',
          quotation_date: q.created_at,
          product_name: '—',
          cas_number: '—',
          quantity: 0,
          unit: '—',
          rate: 0,
          total: 0,
          status: q.status,
          reminder_sent_date: reminderSent,
        });
      } else {
        for (const item of items) {
          flat.push({
            item_id: item.id,
            quotation_id: q.id,
            quotation_number: q.quotation_number,
            company_name: q.company?.company_name || '—',
            quotation_date: q.created_at,
            product_name: item.product_name,
            cas_number: item.cas_number || '—',
            quantity: item.quantity,
            unit: item.unit,
            rate: item.rate,
            total: item.total || item.quantity * item.rate,
            status: q.status,
            reminder_sent_date: reminderSent,
          });
        }
      }
    }
    setRows(flat);
    setLoading(false);
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  const filtered = useMemo(() => {
    let list = [...rows];
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter(r =>
        r.quotation_number.toLowerCase().includes(q) ||
        r.company_name.toLowerCase().includes(q) ||
        r.product_name.toLowerCase().includes(q) ||
        r.cas_number.toLowerCase().includes(q)
      );
    }
    if (statusFilter) list = list.filter(r => r.status === statusFilter);

    list.sort((a, b) => {
      const av = a[sortKey];
      const bv = b[sortKey];
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') cmp = av - bv;
      else cmp = String(av ?? '').localeCompare(String(bv ?? ''));
      return sortDir === 'asc' ? cmp : -cmp;
    });
    return list;
  }, [rows, search, statusFilter, sortKey, sortDir]);

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortKey(key); setSortDir('desc'); }
  }

  async function handleDuplicate(quotationId: string) {
    const { data: q } = await supabase.from('quotations').select('*').eq('id', quotationId).single();
    if (!q) return;
    const { data: numData } = await supabase.rpc('generate_quotation_number');
    const { data: items } = await supabase.from('quotation_items').select('*').eq('quotation_id', quotationId);

    const { data: newQ } = await supabase.from('quotations').insert({
      quotation_number: numData,
      company_id: q.company_id,
      status: 'Draft',
      payment_terms: q.payment_terms,
      lead_time: q.lead_time,
      incoterms: q.incoterms,
      tax_info: q.tax_info,
      notes: q.notes,
      validity_date: q.validity_date,
    }).select().single();

    if (newQ && items) {
      await supabase.from('quotation_items').insert(
        items.map((item: QuotationItem) => ({
          quotation_id: newQ.id,
          product_id: item.product_id,
          product_name: item.product_name,
          cas_number: item.cas_number,
          quantity: item.quantity,
          unit: item.unit,
          rate: item.rate,
          currency: item.currency,
          sort_order: item.sort_order,
        }))
      );
    }
    toast.success(`Duplicated as ${numData}`);
    loadHistory();
  }

  async function handleSendReminder(quotationId: string) {
    setSendingId(quotationId);
    try {
      const emailData = await fetchReminderEmailData(quotationId);
      if (emailData.recipientEmails.length === 0) {
        toast.error('No recipient email found');
        return;
      }
      const result = await sendReminderEmail(emailData);
      if (!result.success) {
        toast.error(result.error || 'Failed to send reminder');
        return;
      }
      await supabase.from('quotations').update({ status: 'Follow-up Pending' }).eq('id', quotationId);
      await supabase.from('email_logs').insert({
        quotation_id: quotationId,
        sent_to: emailData.recipientEmails,
        subject: getReminderEmailSubject(emailData),
        body: buildReminderEmailBody(emailData),
        status: 'sent',
        created_by: user?.id,
      });
      toast.success('Reminder email sent');
      loadHistory();
    } catch {
      toast.error('Failed to send reminder');
    } finally {
      setSendingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await supabase.from('quotations').delete().eq('id', deleteId);
      toast.success('Quotation deleted');
      setDeleteId(null);
      loadHistory();
    } catch {
      toast.error('Failed to delete');
    } finally {
      setDeleting(false);
    }
  }

  async function handleExportAll() {
    const { utils, writeFile } = await import('xlsx');
    const exportRows = filtered.map(r => ({
      'Quotation No': r.quotation_number,
      'Company': r.company_name,
      'Date': formatDate(r.quotation_date),
      'Product': r.product_name,
      'CAS': r.cas_number,
      'Quantity': r.quantity,
      'Unit': r.unit,
      'Rate/Kg': r.rate,
      'Total': r.total,
      'Status': r.status,
      'Reminder Sent': r.reminder_sent_date ? formatDate(r.reminder_sent_date) : '',
    }));
    const ws = utils.json_to_sheet(exportRows);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, 'Quotations');
    writeFile(wb, 'quotation-history.xlsx');
  }

  function SortHeader({ label, field }: { label: string; field: SortKey }) {
    return (
      <th>
        <button type="button" onClick={() => toggleSort(field)} className="flex items-center gap-1 hover:text-surface-900">
          {label}
          <ArrowUpDown className={`w-3 h-3 ${sortKey === field ? 'text-primary-500' : 'text-surface-300'}`} />
        </button>
      </th>
    );
  }

  return (
    <div className="space-y-4">
      <div className="page-header">
        <div>
          <h1 className="page-title">Quotation History</h1>
          <p className="text-sm text-surface-500 mt-0.5">{filtered.length} line items</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleExportAll} className="btn btn-secondary btn-sm">
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          <Link to="/new-quotation" className="btn btn-primary btn-sm">
            <FileText className="w-3.5 h-3.5" /> New
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48 max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search quotation, company, product, CAS..."
            className="form-input pl-9"
          />
        </div>
        <div className="flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-surface-400" />
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value)} className="form-input w-auto min-w-36">
            <option value="">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Sent">Sent</option>
            <option value="Follow-up Pending">Follow-up Pending</option>
            <option value="Closed">Closed</option>
          </select>
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="sheet-scroll">
          <table className="sheet-table sheet-table-compact" style={{ minWidth: '1100px' }}>
            <thead>
              <tr>
                <SortHeader label="Quotation #" field="quotation_number" />
                <SortHeader label="Company" field="company_name" />
                <SortHeader label="Date" field="quotation_date" />
                <SortHeader label="Product" field="product_name" />
                <SortHeader label="CAS" field="cas_number" />
                <SortHeader label="Qty" field="quantity" />
                <th>Unit</th>
                <SortHeader label="Rate/Kg" field="rate" />
                <SortHeader label="Total" field="total" />
                <SortHeader label="Status" field="status" />
                <SortHeader label="Reminder Sent" field="reminder_sent_date" />
                <th className="w-32">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={12} className="py-12 text-center text-surface-400">Loading...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={12} className="py-12 text-center text-surface-400">No quotations found.</td></tr>
              ) : filtered.map(r => (
                <tr key={r.item_id}>
                  <td className="font-mono text-xs text-primary-600">{r.quotation_number}</td>
                  <td className="text-surface-800">{r.company_name}</td>
                  <td className="text-surface-500 text-xs whitespace-nowrap">{formatDate(r.quotation_date)}</td>
                  <td className="font-medium text-surface-800">{r.product_name}</td>
                  <td className="font-mono text-xs text-surface-600">{r.cas_number}</td>
                  <td className="font-mono text-right">{r.quantity || '—'}</td>
                  <td className="text-surface-500">{r.unit}</td>
                  <td className="font-mono text-right">{r.rate ? formatCurrency(r.rate, 'INR') : '—'}</td>
                  <td className="font-mono text-right">{r.total ? formatCurrency(r.total, 'INR') : '—'}</td>
                  <td><span className={statusBadgeClass(r.status)}>{r.status}</span></td>
                  <td className="text-xs text-surface-500 whitespace-nowrap">
                    {r.reminder_sent_date ? formatDate(r.reminder_sent_date) : '—'}
                  </td>
                  <td>
                    <div className="flex items-center gap-0.5">
                      <button onClick={() => setPreviewId(r.quotation_id)} className="p-1 text-surface-400 hover:text-primary-600 rounded" title="View">
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setPreviewId(r.quotation_id)}
                        className="p-1 text-surface-400 hover:text-blue-600 rounded"
                        title="Resend quotation"
                      >
                        <Send className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleSendReminder(r.quotation_id)}
                        disabled={sendingId === r.quotation_id}
                        className="p-1 text-surface-400 hover:text-amber-600 rounded"
                        title="Reminder email"
                      >
                        {sendingId === r.quotation_id
                          ? <span className="w-3.5 h-3.5 border border-amber-300 border-t-amber-600 rounded-full animate-spin block" />
                          : <Mail className="w-3.5 h-3.5" />
                        }
                      </button>
                      <Link to="/followups" className="p-1 text-surface-400 hover:text-green-600 rounded" title="Follow-ups">
                        <Bell className="w-3.5 h-3.5" />
                      </Link>
                      <button onClick={() => handleDuplicate(r.quotation_id)} className="p-1 text-surface-400 hover:text-surface-700 rounded" title="Duplicate">
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setDeleteId(r.quotation_id)} className="p-1 text-surface-400 hover:text-red-600 rounded" title="Delete">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {previewId && (
        <QuotationPreview
          quotationId={previewId}
          onClose={() => { setPreviewId(null); navigate('/quotations'); loadHistory(); }}
        />
      )}

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Quotation"
        message="This will permanently delete the quotation and all its items and reminders."
      />
    </div>
  );
}
