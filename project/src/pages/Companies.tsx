import { useEffect, useState, useCallback } from 'react';
import { Plus, Search, Edit2, Trash2, Mail, Building2, Upload, Download } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Company } from '../lib/types';
import { formatDate, debounce } from '../lib/utils';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import ImportModal from '../components/ui/ImportModal';
import toast from 'react-hot-toast';

interface CompanyForm {
  company_name: string;
  phone: string;
  address: string;
  notes: string;
  emails: { email: string; label: string; is_primary: boolean }[];
}

const EMPTY_FORM: CompanyForm = {
  company_name: '', phone: '', address: '', notes: '',
  emails: [{ email: '', label: '', is_primary: true }]
};

export default function Companies() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState<CompanyForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const PAGE_SIZE = 25;

  const loadCompanies = useCallback(async (q: string, p: number) => {
    setLoading(true);
    let query = supabase
      .from('companies')
      .select('*, company_emails(*)', { count: 'exact' })
      .order('company_name')
      .range(p * PAGE_SIZE, (p + 1) * PAGE_SIZE - 1);

    if (q.trim()) {
      query = query.ilike('company_name', `%${q.trim()}%`);
    }

    const { data, count } = await query;
    setCompanies((data as Company[]) || []);
    setTotal(count || 0);
    setLoading(false);
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const debouncedSearch = useCallback(debounce((q: string) => {
    setPage(0);
    loadCompanies(q, 0);
  }, 300), [loadCompanies]);

  useEffect(() => { loadCompanies(search, page); }, [page]);
  useEffect(() => { debouncedSearch(search); }, [search]);

  function openAdd() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(company: Company) {
    setEditing(company);
    setForm({
      company_name: company.company_name,
      phone: company.phone || '',
      address: company.address || '',
      notes: company.notes || '',
      emails: company.company_emails?.length
        ? company.company_emails.map(e => ({ email: e.email, label: e.label, is_primary: e.is_primary }))
        : [{ email: '', label: '', is_primary: true }]
    });
    setModalOpen(true);
  }

  async function handleSave() {
    if (!form.company_name.trim()) { toast.error('Company name required'); return; }

    const validEmails = form.emails.filter(e => e.email.trim());
    setSaving(true);

    try {
      let companyId = editing?.id;

      if (editing) {
        await supabase.from('companies').update({
          company_name: form.company_name.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          notes: form.notes.trim(),
        }).eq('id', editing.id);

        // Replace emails
        await supabase.from('company_emails').delete().eq('company_id', editing.id);
      } else {
        const { data } = await supabase.from('companies').insert({
          company_name: form.company_name.trim(),
          phone: form.phone.trim(),
          address: form.address.trim(),
          notes: form.notes.trim(),
        }).select().single();
        companyId = data.id;
      }

      if (validEmails.length > 0 && companyId) {
        await supabase.from('company_emails').insert(
          validEmails.map((e, i) => ({
            company_id: companyId!,
            email: e.email.trim(),
            label: e.label.trim(),
            is_primary: i === 0,
          }))
        );
      }

      toast.success(editing ? 'Company updated' : 'Company added');
      setModalOpen(false);
      loadCompanies(search, page);
    } catch {
      toast.error('Failed to save company');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await supabase.from('companies').delete().eq('id', deleteId);
      toast.success('Company deleted');
      setDeleteId(null);
      loadCompanies(search, page);
    } catch {
      toast.error('Failed to delete');
    } finally {
      setDeleting(false);
    }
  }

  async function handleImport(data: Record<string, string>[]) {
    let success = 0;
    const errors: string[] = [];

    for (const row of data) {
      const name = row['Company Name'] || row['company_name'] || row['Name'] || '';
      if (!name.trim()) { errors.push(`Row skipped: missing company name`); continue; }

      try {
        const { data: company } = await supabase.from('companies').insert({
          company_name: name.trim(),
          phone: row['Phone'] || row['phone'] || '',
          address: row['Address'] || row['address'] || '',
        }).select().single();

        const emails = ['Email1', 'Email2', 'Email3', 'Email4', 'Email5']
          .map(k => row[k] || row[k.toLowerCase()] || '')
          .filter(Boolean)
          .map((email, i) => ({ company_id: company.id, email: email.trim(), label: '', is_primary: i === 0 }));

        if (emails.length > 0) {
          await supabase.from('company_emails').insert(emails);
        }
        success++;
      } catch (e: unknown) {
        errors.push(`${name}: ${e instanceof Error ? e.message : 'Error'}`);
      }
    }

    loadCompanies(search, page);
    return { success, errors };
  }

  function addEmailField() {
    setForm(f => ({ ...f, emails: [...f.emails, { email: '', label: '', is_primary: false }] }));
  }

  function removeEmailField(i: number) {
    setForm(f => ({ ...f, emails: f.emails.filter((_, idx) => idx !== i) }));
  }

  function updateEmail(i: number, field: string, value: string) {
    setForm(f => ({
      ...f,
      emails: f.emails.map((e, idx) => idx === i ? { ...e, [field]: value } : e)
    }));
  }

  async function exportCSV() {
    const { data } = await supabase.from('companies').select('*, company_emails(*)').order('company_name');
    if (!data) return;

    const rows = data.flatMap((c: Company) => {
      const emails = c.company_emails || [];
      return [{
        'Company Name': c.company_name,
        'Phone': c.phone,
        'Address': c.address,
        'Email1': emails[0]?.email || '',
        'Email2': emails[1]?.email || '',
        'Email3': emails[2]?.email || '',
        'Email4': emails[3]?.email || '',
        'Created At': formatDate(c.created_at),
      }];
    });

    const { utils, writeFile } = await import('xlsx');
    const ws = utils.json_to_sheet(rows);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, 'Companies');
    writeFile(wb, 'companies.xlsx');
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Companies</h1>
          <p className="text-sm text-surface-500 mt-0.5">{total} companies</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setImportOpen(true)} className="btn btn-secondary btn-sm">
            <Upload className="w-3.5 h-3.5" />
            Import
          </button>
          <button onClick={exportCSV} className="btn btn-secondary btn-sm">
            <Download className="w-3.5 h-3.5" />
            Export
          </button>
          <button onClick={openAdd} className="btn btn-primary btn-sm">
            <Plus className="w-3.5 h-3.5" />
            Add Company
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search companies..."
          className="form-input pl-9"
        />
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="sheet-table">
            <thead>
              <tr>
                <th>Company Name</th>
                <th>Emails</th>
                <th>Phone</th>
                <th>Added</th>
                <th className="w-20">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="py-12 text-center text-surface-400">Loading...</td></tr>
              ) : companies.length === 0 ? (
                <tr><td colSpan={5} className="py-12 text-center text-surface-400">
                  {search ? 'No companies found' : 'No companies yet. Add your first company.'}
                </td></tr>
              ) : companies.map(company => (
                <>
                  <tr key={company.id}>
                    <td>
                      <button
                        onClick={() => setExpandedId(expandedId === company.id ? null : company.id)}
                        className="flex items-center gap-1.5 font-medium text-surface-900 hover:text-primary-600"
                      >
                        <Building2 className="w-3.5 h-3.5 text-surface-400" />
                        {company.company_name}
                      </button>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-1">
                        {company.company_emails?.slice(0, 3).map(e => (
                          <span key={e.id} className="flex items-center gap-1 text-xs text-surface-600 bg-surface-50 px-2 py-0.5 rounded border border-surface-200">
                            <Mail className="w-2.5 h-2.5" />
                            {e.email}
                          </span>
                        ))}
                        {(company.company_emails?.length || 0) > 3 && (
                          <span className="text-xs text-surface-400">+{(company.company_emails?.length || 0) - 3}</span>
                        )}
                      </div>
                    </td>
                    <td className="text-surface-600 text-sm">{company.phone || '-'}</td>
                    <td className="text-surface-400 text-xs">{formatDate(company.created_at)}</td>
                    <td>
                      <div className="flex items-center gap-1">
                        <button onClick={() => openEdit(company)} className="p-1 text-surface-400 hover:text-primary-600 hover:bg-primary-50 rounded">
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => setDeleteId(company.id)} className="p-1 text-surface-400 hover:text-red-600 hover:bg-red-50 rounded">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                  {expandedId === company.id && (
                    <tr key={`${company.id}-expanded`}>
                      <td colSpan={5} className="bg-surface-50 px-8 py-3">
                        <div className="grid grid-cols-2 gap-4 text-sm">
                          {company.address && <div><span className="font-medium text-surface-600">Address:</span> <span className="text-surface-700">{company.address}</span></div>}
                          {company.notes && <div><span className="font-medium text-surface-600">Notes:</span> <span className="text-surface-700">{company.notes}</span></div>}
                          <div className="col-span-2">
                            <span className="font-medium text-surface-600">All Emails:</span>
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {company.company_emails?.map(e => (
                                <span key={e.id} className="flex items-center gap-1 text-xs bg-white border border-surface-200 rounded px-2 py-1">
                                  <Mail className="w-3 h-3 text-surface-400" />
                                  {e.email}
                                  {e.label && <span className="text-surface-400">({e.label})</span>}
                                  {e.is_primary && <span className="text-primary-500 text-2xs">PRIMARY</span>}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-surface-100">
            <p className="text-xs text-surface-500">
              {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
            </p>
            <div className="flex items-center gap-1">
              <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="btn btn-secondary btn-xs disabled:opacity-40">Prev</button>
              <button disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)} className="btn btn-secondary btn-xs disabled:opacity-40">Next</button>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Company' : 'Add Company'}
        size="md"
        footer={
          <>
            <button onClick={() => setModalOpen(false)} className="btn btn-secondary btn-sm">Cancel</button>
            <button onClick={handleSave} disabled={saving} className="btn btn-primary btn-sm">
              {saving ? <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : editing ? 'Update' : 'Add Company'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <label className="form-label">Company Name *</label>
            <input value={form.company_name} onChange={e => setForm(f => ({ ...f, company_name: e.target.value }))} className="form-input" placeholder="e.g. Acme Chemicals Ltd" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Phone</label>
              <input value={form.phone} onChange={e => setForm(f => ({ ...f, phone: e.target.value }))} className="form-input" placeholder="+91 9876543210" />
            </div>
            <div>
              <label className="form-label">Address</label>
              <input value={form.address} onChange={e => setForm(f => ({ ...f, address: e.target.value }))} className="form-input" placeholder="City, State" />
            </div>
          </div>

          {/* Email fields */}
          <div>
            <label className="form-label">Email Addresses</label>
            <div className="space-y-2">
              {form.emails.map((emailEntry, i) => (
                <div key={i} className="flex gap-2">
                  <input
                    value={emailEntry.email}
                    onChange={e => updateEmail(i, 'email', e.target.value)}
                    className="form-input flex-1"
                    placeholder={`email${i + 1}@company.com`}
                    type="email"
                  />
                  <input
                    value={emailEntry.label}
                    onChange={e => updateEmail(i, 'label', e.target.value)}
                    className="form-input w-28"
                    placeholder="Label"
                  />
                  {form.emails.length > 1 && (
                    <button type="button" onClick={() => removeEmailField(i)} className="p-2 text-red-400 hover:text-red-600">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            <button type="button" onClick={addEmailField} className="mt-2 btn btn-ghost btn-xs">
              <Plus className="w-3.5 h-3.5" />
              Add Email
            </button>
          </div>

          <div>
            <label className="form-label">Notes</label>
            <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className="form-input resize-none h-16" placeholder="Optional notes..." />
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Company"
        message="This will permanently delete the company and all associated emails. This action cannot be undone."
        confirmLabel="Delete"
      />

      <ImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImport}
        title="Companies"
        templateColumns={['Company Name', 'Phone', 'Address', 'Email1', 'Email2', 'Email3', 'Email4']}
        templateExample={[['Acme Chemicals', '+91 9876543210', 'Mumbai', 'john@acme.com', 'jane@acme.com', '', '']]}
      />
    </div>
  );
}
