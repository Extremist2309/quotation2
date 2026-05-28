import { useEffect, useState, useCallback, useMemo } from 'react';
import {
  Plus, Trash2, Zap, FileText, AlertCircle, Check,
} from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Company, CompanyEmail, Product, PriceMaster } from '../lib/types';
import { generateId, debounce } from '../lib/utils';
import { findMatchingSlab } from '../lib/pricing';
import { useAuth } from '../contexts/AuthContext';
import QuotationPreview from '../components/quotation/QuotationPreview';
import SearchableDropdown, { DropdownOption } from '../components/ui/SearchableDropdown';
import NumericInput from '../components/ui/NumericInput';
import EmailMultiSelect from '../components/ui/EmailMultiSelect';
import { focusFieldInRow } from '../hooks/useSpreadsheetNav';
import toast from 'react-hot-toast';

interface RowData {
  id: string;
  company_id: string;
  company_name: string;
  company_emails: CompanyEmail[];
  selected_emails: string[];
  product_id: string;
  product_name: string;
  cas_number: string;
  quantity: string;
  unit: string;
  price_per_kg: string;
  matched_slab: PriceMaster | null;
  loading_price: boolean;
}

function emptyRow(): RowData {
  return {
    id: generateId(),
    company_id: '', company_name: '', company_emails: [], selected_emails: [],
    product_id: '', product_name: '', cas_number: '',
    quantity: '', unit: 'kg', price_per_kg: '',
    matched_slab: null, loading_price: false,
  };
}

export default function NewQuotation() {
  const { user } = useAuth();
  const [rows, setRows] = useState<RowData[]>([emptyRow()]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [saving, setSaving] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [savedQuotationId, setSavedQuotationId] = useState<string | null>(null);

  // Terms state
  const [terms, setTerms] = useState({
    payment_terms: 'Advance Payment',
    lead_time: '2-3 Weeks',
    incoterms: 'Ex-Works',
    tax_info: 'GST Extra as applicable',
    validity_date: '',
    notes: '',
  });

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    const [{ data: comps }, { data: prods }] = await Promise.all([
      supabase.from('companies').select('*, company_emails(*)').order('company_name'),
      supabase.from('products').select('*').order('product_name'),
    ]);
    setCompanies((comps as Company[]) || []);
    setProducts((prods as Product[]) || []);
  }

  const companyOptions: DropdownOption[] = useMemo(() =>
    companies.map(c => ({
      value: c.id,
      label: c.company_name,
      sublabel: `${c.company_emails?.length || 0} email(s)`,
    })), [companies]);

  const productOptions: DropdownOption[] = useMemo(() =>
    products.map(p => ({
      value: p.id,
      label: p.product_name,
      sublabel: p.cas_number || undefined,
      meta: p.cas_number || undefined,
    })), [products]);

  const casOptions: DropdownOption[] = useMemo(() =>
    products.filter(p => p.cas_number).map(p => ({
      value: p.id,
      label: p.cas_number,
      sublabel: p.product_name,
    })), [products]);

  function updateRow(id: string, updates: Partial<RowData>) {
    setRows(r => r.map(row => row.id === id ? { ...row, ...updates } : row));
  }

  function selectCompany(rowId: string, company: Company) {
    const emails = company.company_emails || [];
    updateRow(rowId, {
      company_id: company.id,
      company_name: company.company_name,
      company_emails: emails,
      selected_emails: emails.filter(e => e.is_primary).map(e => e.email),
    });
  }

  function selectProduct(rowId: string, product: Product) {
    const row = rows.find(r => r.id === rowId);
    updateRow(rowId, {
      product_id: product.id,
      product_name: product.product_name,
      cas_number: product.cas_number || '',
    });
    // Auto-fetch price if quantity already set
    if (row?.quantity) {
      fetchPrice(rowId, product.id, parseFloat(row.quantity), row.unit);
    }
  }

  async function fetchPrice(rowId: string, productId: string, quantity: number, unit: string) {
    if (!productId || !quantity || isNaN(quantity)) return;
    updateRow(rowId, { loading_price: true, matched_slab: null });

    const slab = await findMatchingSlab(productId, quantity, unit);
    updateRow(rowId, {
      loading_price: false,
      matched_slab: slab,
      price_per_kg: slab ? slab.price.toString() : '',
    });
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const debouncedFetchPrice = useCallback(debounce(fetchPrice, 400), []);

  function handleQuantityChange(rowId: string, value: string) {
    updateRow(rowId, { quantity: value, matched_slab: null });
    const row = rows.find(r => r.id === rowId);
    const qty = parseFloat(value);
    if (row?.product_id && value && !isNaN(qty) && qty > 0) {
      debouncedFetchPrice(rowId, row.product_id, qty, row.unit);
    }
  }

  function toggleEmail(rowId: string, email: string) {
    setRows(r => r.map(row => {
      if (row.id !== rowId) return row;
      const selected = row.selected_emails.includes(email)
        ? row.selected_emails.filter(e => e !== email)
        : [...row.selected_emails, email];
      return { ...row, selected_emails: selected };
    }));
  }

  function addRow() {
    setRows(r => [...r, emptyRow()]);
  }

  function deleteRow(id: string) {
    if (rows.length === 1) return;
    setRows(r => r.filter(row => row.id !== id));
  }

  function duplicateRow(id: string) {
    const row = rows.find(r => r.id === id);
    if (!row) return;
    const newRow = { ...row, id: generateId(), quantity: '', price_per_kg: '', matched_slab: null };
    setRows(r => {
      const idx = r.findIndex(x => x.id === id);
      return [...r.slice(0, idx + 1), newRow, ...r.slice(idx + 1)];
    });
  }

  // Group rows by company for quotation generation
  function getGroupedRows() {
    const groups = new Map<string, RowData[]>();
    for (const row of rows) {
      if (!row.company_id || !row.product_name || !row.quantity) continue;
      if (!groups.has(row.company_id)) groups.set(row.company_id, []);
      groups.get(row.company_id)!.push(row);
    }
    return groups;
  }

  async function generateQuotations() {
    const groups = getGroupedRows();
    if (groups.size === 0) {
      toast.error('Fill in at least one complete row (company + product + quantity)');
      return;
    }

    setSaving(true);
    let firstId: string | null = null;

    try {
      for (const [companyId, groupRows] of groups.entries()) {
        const emails = [...new Set(groupRows.flatMap(r => r.selected_emails))];

        // Get next quotation number
        const { data: numData } = await supabase.rpc('generate_quotation_number');
        const quotationNumber = numData as string;

        const { data: quotation } = await supabase.from('quotations').insert({
          quotation_number: quotationNumber,
          company_id: companyId,
          created_by: user?.id,
          status: 'Draft',
          payment_terms: terms.payment_terms,
          lead_time: terms.lead_time,
          incoterms: terms.incoterms,
          tax_info: terms.tax_info,
          validity_date: terms.validity_date || null,
          notes: terms.notes,
        }).select().single();

        if (!quotation) continue;
        if (!firstId) firstId = quotation.id;

        // Insert items
        const items = groupRows.map((row, i) => ({
          quotation_id: quotation.id,
          product_id: row.product_id || null,
          product_name: row.product_name,
          cas_number: row.cas_number,
          quantity: parseFloat(row.quantity) || 0,
          unit: row.unit,
          rate: parseFloat(row.price_per_kg) || 0,
          currency: 'INR',
          sort_order: i,
        }));

        await supabase.from('quotation_items').insert(items);

        // Log emails
        if (emails.length > 0) {
          await supabase.from('email_logs').insert({
            quotation_id: quotation.id,
            sent_to: emails,
            subject: `Quotation ${quotationNumber}`,
            body: '',
            status: 'draft',
            created_by: user?.id,
          });
        }
      }

      toast.success(`${groups.size} quotation${groups.size > 1 ? 's' : ''} generated`);
      setSavedQuotationId(firstId);
      setPreviewOpen(true);
    } catch (e) {
      console.error(e);
      toast.error('Failed to generate quotation');
    } finally {
      setSaving(false);
    }
  }

  function handleClear() {
    setRows([emptyRow()]);
    setSavedQuotationId(null);
  }

  const validRowCount = rows.filter(r => r.company_id && r.product_name && r.quantity).length;

  return (
    <div className="space-y-4">
      <div className="page-header">
        <div>
          <h1 className="page-title">New Quotation</h1>
          <p className="text-sm text-surface-500 mt-0.5">Spreadsheet-style entry. Add one row per product/quantity.</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={handleClear} className="btn btn-secondary btn-sm">Clear</button>
          <button
            onClick={generateQuotations}
            disabled={saving || validRowCount === 0}
            className="btn btn-primary btn-sm"
          >
            {saving ? (
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <FileText className="w-3.5 h-3.5" />
            )}
            Generate Quotation{validRowCount > 0 ? ` (${validRowCount})` : ''}
          </button>
        </div>
      </div>

      {/* Info banner */}
      <div className="flex items-start gap-2 p-3 bg-blue-50 border border-blue-100 rounded-lg">
        <Zap className="w-4 h-4 text-blue-500 mt-0.5 flex-shrink-0" />
        <p className="text-xs text-blue-700">
          <strong>Smart Pricing:</strong> Enter quantity to auto-match price slabs. Same company merges into one quotation.
          Multiple quantities for the same product appear as separate rows in one quotation.
        </p>
      </div>

      {/* Spreadsheet table */}
      <div className="card overflow-hidden">
        <div className="sheet-scroll overflow-x-auto">
          <table className="sheet-table" style={{ minWidth: '960px' }}>
            <thead>
              <tr>
                <th className="w-8">#</th>
                <th style={{ minWidth: '200px' }}>Company</th>
                <th style={{ minWidth: '180px' }}>Email(s)</th>
                <th style={{ minWidth: '200px' }}>Product</th>
                <th style={{ minWidth: '130px' }}>CAS Number</th>
                <th style={{ minWidth: '100px' }}>Qty</th>
                <th style={{ minWidth: '70px' }}>Unit</th>
                <th style={{ minWidth: '130px' }}>Price/Kg</th>
                <th className="w-20">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <QuotationRow
                  key={row.id}
                  row={row}
                  idx={idx}
                  companies={companies}
                  products={products}
                  companyOptions={companyOptions}
                  productOptions={productOptions}
                  casOptions={casOptions}
                  onSelectCompany={(c) => selectCompany(row.id, c)}
                  onSelectProduct={(p) => selectProduct(row.id, p)}
                  onUpdateRow={(updates) => updateRow(row.id, updates)}
                  onQuantityChange={(v) => handleQuantityChange(row.id, v)}
                  onToggleEmail={(email) => toggleEmail(row.id, email)}
                  onDelete={() => deleteRow(row.id)}
                  onAddRow={addRow}
                  canDelete={rows.length > 1}
                />
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-surface-100 flex items-center justify-between">
          <button onClick={addRow} className="btn btn-ghost btn-sm">
            <Plus className="w-3.5 h-3.5" />
            Add Row
          </button>
          <p className="text-xs text-surface-400">{rows.length} row{rows.length > 1 ? 's' : ''}</p>
        </div>
      </div>

      {/* Terms section */}
      <div className="card p-5">
        <h2 className="text-sm font-semibold text-surface-800 mb-4">Commercial Terms</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div>
            <label className="form-label">Payment Terms</label>
            <input value={terms.payment_terms} onChange={e => setTerms(t => ({ ...t, payment_terms: e.target.value }))} className="form-input" />
          </div>
          <div>
            <label className="form-label">Lead Time</label>
            <input value={terms.lead_time} onChange={e => setTerms(t => ({ ...t, lead_time: e.target.value }))} className="form-input" />
          </div>
          <div>
            <label className="form-label">Incoterms</label>
            <input value={terms.incoterms} onChange={e => setTerms(t => ({ ...t, incoterms: e.target.value }))} className="form-input" />
          </div>
          <div>
            <label className="form-label">Tax Info</label>
            <input value={terms.tax_info} onChange={e => setTerms(t => ({ ...t, tax_info: e.target.value }))} className="form-input" />
          </div>
          <div>
            <label className="form-label">Validity Date</label>
            <input type="date" value={terms.validity_date} onChange={e => setTerms(t => ({ ...t, validity_date: e.target.value }))} className="form-input" />
          </div>
          <div>
            <label className="form-label">Notes</label>
            <input value={terms.notes} onChange={e => setTerms(t => ({ ...t, notes: e.target.value }))} className="form-input" placeholder="Optional..." />
          </div>
        </div>
      </div>

      {/* Preview modal */}
      {previewOpen && savedQuotationId && (
        <QuotationPreview
          quotationId={savedQuotationId}
          onClose={() => { setPreviewOpen(false); handleClear(); }}
        />
      )}
    </div>
  );
}

// ─── Row Component ────────────────────────────────────────────────────────────

interface RowProps {
  row: RowData;
  idx: number;
  companies: Company[];
  products: Product[];
  companyOptions: DropdownOption[];
  productOptions: DropdownOption[];
  casOptions: DropdownOption[];
  onSelectCompany: (c: Company) => void;
  onSelectProduct: (p: Product) => void;
  onUpdateRow: (u: Partial<RowData>) => void;
  onQuantityChange: (v: string) => void;
  onToggleEmail: (email: string) => void;
  onDelete: () => void;
  onAddRow: () => void;
  canDelete: boolean;
}

function QuotationRow({
  row, idx, companies, products, companyOptions, productOptions, casOptions,
  onSelectCompany, onSelectProduct, onUpdateRow, onQuantityChange,
  onToggleEmail, onDelete, onAddRow, canDelete,
}: RowProps) {
  return (
    <tr data-row-id={row.id}>
      <td className="text-center text-xs text-surface-400 font-mono">{idx + 1}</td>

      <td data-field="company">
        <SearchableDropdown
          value={row.company_id}
          displayValue={row.company_name}
          options={companyOptions}
          placeholder="Search company..."
          clearable
          onChange={(id) => {
            if (!id) {
              onUpdateRow({ company_id: '', company_name: '', company_emails: [], selected_emails: [] });
              return;
            }
            const c = companies.find(x => x.id === id);
            if (c) {
              onSelectCompany(c);
              setTimeout(() => focusFieldInRow(row.id, 'email'), 0);
            }
          }}
        />
      </td>

      <td data-field="email">
        <EmailMultiSelect
          rowId={row.id}
          emails={row.company_emails}
          selected={row.selected_emails}
          disabled={!row.company_id}
          onToggle={onToggleEmail}
          onSelectAll={() => row.company_emails.forEach(e => {
            if (!row.selected_emails.includes(e.email)) onToggleEmail(e.email);
          })}
          onClearAll={() => row.selected_emails.forEach(e => onToggleEmail(e))}
        />
      </td>

      <td data-field="product">
        <SearchableDropdown
          value={row.product_id}
          displayValue={row.product_name}
          options={productOptions}
          placeholder="Search product..."
          clearable
          onChange={(id) => {
            if (!id) {
              onUpdateRow({ product_id: '', product_name: '', cas_number: '', matched_slab: null, price_per_kg: '' });
              return;
            }
            const p = products.find(x => x.id === id);
            if (p) {
              onSelectProduct(p);
              setTimeout(() => focusFieldInRow(row.id, 'quantity'), 0);
            }
          }}
        />
      </td>

      <td data-field="cas">
        <SearchableDropdown
          value={row.product_id}
          displayValue={row.cas_number}
          options={casOptions}
          placeholder="CAS No."
          clearable={!!row.product_id}
          onChange={(id) => {
            if (!id) {
              onUpdateRow({ product_id: '', product_name: '', cas_number: '', matched_slab: null, price_per_kg: '' });
              return;
            }
            const p = products.find(x => x.id === id);
            if (p) onSelectProduct(p);
          }}
        />
      </td>

      <td data-field="quantity">
        <NumericInput
          value={row.quantity}
          onChange={onQuantityChange}
          placeholder=""
          onEnter={() => focusFieldInRow(row.id, 'unit')}
        />
      </td>

      <td data-field="unit">
        <select
          value={row.unit}
          onChange={e => onUpdateRow({ unit: e.target.value })}
          className="cell-input"
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              focusFieldInRow(row.id, 'price');
            }
          }}
        >
          <option value="kg">kg</option>
          <option value="gm">gm</option>
          <option value="L">L</option>
        </select>
      </td>

      <td data-field="price">
        <div className="flex items-center gap-1">
          <NumericInput
            value={row.price_per_kg}
            onChange={v => onUpdateRow({ price_per_kg: v })}
            placeholder="Auto"
            className="flex-1"
            onEnter={onAddRow}
          />
          {row.loading_price && (
            <span className="w-3 h-3 border border-primary-300 border-t-primary-600 rounded-full animate-spin flex-shrink-0" />
          )}
          {row.matched_slab && !row.loading_price && (
            <span title={`Slab: ${row.matched_slab.quantity_from}–${row.matched_slab.quantity_to} kg`}>
              <Check className="w-3 h-3 text-green-500 flex-shrink-0" />
            </span>
          )}
          {!row.matched_slab && !row.loading_price && row.product_id && row.quantity && (
            <span title="No matching price slab">
              <AlertCircle className="w-3 h-3 text-amber-400 flex-shrink-0" />
            </span>
          )}
        </div>
        {row.matched_slab && (
          <p className="text-2xs text-surface-400 mt-0.5 font-mono">
            {row.matched_slab.quantity_from}–{row.matched_slab.quantity_to} kg
          </p>
        )}
      </td>

      <td>
        {canDelete && (
          <button type="button" onClick={onDelete} className="p-1 text-surface-300 hover:text-red-500 rounded">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        )}
      </td>
    </tr>
  );
}
