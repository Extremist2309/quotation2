import { useEffect, useState, useCallback, useRef } from 'react';
import { Search, Upload, Download, Edit2, Trash2, FileSpreadsheet, X, Check } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { PriceMaster as PriceMasterType, Product } from '../lib/types';
import { formatCurrency, debounce, formatDate } from '../lib/utils';
import { parseExcelSheet, ParseResult, readFileAsSheetData } from '../lib/excelParser';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import toast from 'react-hot-toast';

interface FlatRow {
  productId: string;
  productName: string;
  casNumber: string;
  slabId: string;
  quantityFrom: number;
  quantityTo: number;
  unit: string;
  price: number;
  currency: string;
  updatedAt: string;
}

export default function PriceMaster() {
  const [rows, setRows] = useState<FlatRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Inline editing
  const [editingSlabId, setEditingSlabId] = useState<string | null>(null);
  const [editPrice, setEditPrice] = useState('');

  // Excel import
  const [importing, setImporting] = useState(false);
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [savingImport, setSavingImport] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0 });
  const fileRef = useRef<HTMLInputElement>(null);

  const PAGE_SIZE = 50;

  const loadData = useCallback(async (q: string, p: number) => {
    setLoading(true);

    let prodQuery = supabase.from('products').select('*').order('product_name');
    if (q.trim()) {
      prodQuery = prodQuery.or(`product_name.ilike.%${q.trim()}%,cas_number.ilike.%${q.trim()}%`);
    }
    prodQuery = prodQuery.range(p * PAGE_SIZE, (p + 1) * PAGE_SIZE - 1);

    const { data: prods } = await prodQuery;
    if (!prods || prods.length === 0) {
      setRows([]);
      setLoading(false);
      return;
    }

    const ids = (prods as Product[]).map(pr => pr.id);
    const { data: slabs } = await supabase
      .from('price_master')
      .select('*')
      .in('product_id', ids)
      .order('quantity_from');

    const productMap = new Map((prods as Product[]).map(pr => [pr.id, pr]));

    const flatRows: FlatRow[] = [];
    for (const slab of (slabs as PriceMasterType[]) || []) {
      const prod = productMap.get(slab.product_id);
      if (!prod) continue;
      flatRows.push({
        productId: prod.id,
        productName: prod.product_name,
        casNumber: prod.cas_number || '',
        slabId: slab.id,
        quantityFrom: slab.quantity_from,
        quantityTo: slab.quantity_to,
        unit: slab.unit,
        price: slab.price,
        currency: slab.currency,
        updatedAt: slab.updated_at,
      });
    }

    setRows(flatRows);
    setLoading(false);
  }, []);

  const debouncedSearch = useCallback(
    debounce((q: string) => { setPage(0); loadData(q, 0); }, 300),
    [loadData]
  );

  useEffect(() => { loadData(search, page); }, [page]);
  useEffect(() => { debouncedSearch(search); }, [search]);

  // ── Inline edit ──────────────────────────────────────────────────────────────
  function startEdit(row: FlatRow) {
    setEditingSlabId(row.slabId);
    setEditPrice(row.price.toString());
  }

  async function saveEdit() {
    if (!editingSlabId || !editPrice) return;
    const newPrice = parseFloat(editPrice);
    if (isNaN(newPrice)) { toast.error('Invalid price'); return; }

    try {
      await supabase.from('price_master').update({ price: newPrice }).eq('id', editingSlabId);
      toast.success('Price updated');
      setEditingSlabId(null);
      loadData(search, page);
    } catch {
      toast.error('Failed to update');
    }
  }

  function cancelEdit() {
    setEditingSlabId(null);
    setEditPrice('');
  }

  // ── Delete ────────────────────────────────────────────────────────────────────
  async function handleDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await supabase.from('price_master').delete().eq('id', deleteId);
      toast.success('Slab deleted');
      setDeleteId(null);
      loadData(search, page);
    } catch {
      toast.error('Failed to delete');
    } finally {
      setDeleting(false);
    }
  }

  // ── Excel Import ──────────────────────────────────────────────────────────────
  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setParseResult(null);

    try {
      const sheetData = await readFileAsSheetData(file);
      const result = parseExcelSheet(sheetData);
      setParseResult(result);

      if (result.rows.length === 0) {
        if (result.headerRowIndex === 0 && result.slabColumns.length === 0) {
          toast.error('Could not find header row. Ensure your sheet has column headers like "Product Name", "CAS No.", and quantity slabs like "101-250 Kg".');
        } else {
          toast.error(`Found ${result.slabColumns.length} slab columns but no valid product rows.`);
        }
      } else {
        toast.success(`Detected ${result.rows.length} products with ${result.totalSlabs} price slabs`);
      }
    } catch (err) {
      toast.error('Failed to parse file');
      console.error(err);
    }

    if (fileRef.current) fileRef.current.value = '';
  }

  async function confirmImport() {
    if (!parseResult || parseResult.rows.length === 0) return;
    setSavingImport(true);
    let successSlabs = 0;
    const total = parseResult.rows.length;
    setImportProgress({ current: 0, total });

    for (let i = 0; i < parseResult.rows.length; i++) {
      const row = parseResult.rows[i];
      setImportProgress({ current: i + 1, total });

      try {
        let productId: string;
        if (row.cas_number) {
          const { data: existing } = await supabase.from('products').select('id').eq('cas_number', row.cas_number).maybeSingle();
          if (existing) {
            productId = existing.id;
          } else {
            const { data: inserted } = await supabase.from('products').insert({
              product_name: row.product_name,
              cas_number: row.cas_number,
              end_use_api_name: row.end_use_api_name,
              category: row.category,
            }).select('id').single();
            productId = inserted!.id;
          }
        } else {
          const { data: existing } = await supabase.from('products').select('id').ilike('product_name', row.product_name).maybeSingle();
          if (existing) {
            productId = existing.id;
          } else {
            const { data: inserted } = await supabase.from('products').insert({
              product_name: row.product_name,
              cas_number: '',
              end_use_api_name: row.end_use_api_name,
              category: row.category,
            }).select('id').single();
            productId = inserted!.id;
          }
        }

        if (row.slabs.length > 0) {
          await supabase.from('price_master').delete().eq('product_id', productId);
          const { error } = await supabase.from('price_master').insert(
            row.slabs.map(s => ({
              product_id: productId,
              quantity_from: s.quantity_from,
              quantity_to: s.quantity_to,
              unit: s.unit,
              price: s.price,
              currency: 'INR',
            }))
          );
          if (!error) successSlabs += row.slabs.length;
        }
      } catch {
        // skip
      }
    }

    setSavingImport(false);
    setParseResult(null);
    setImporting(false);
    toast.success(`${successSlabs} price slabs imported`);
    loadData(search, page);
  }

  async function exportExcel() {
    const { data } = await supabase.from('price_master').select('*, product:products(product_name, cas_number)').order('quantity_from');
    if (!data) return;

    const rows = (data as (PriceMasterType & { product: Product })[]).map(s => ({
      'Product Name': s.product?.product_name,
      'CAS Number': s.product?.cas_number,
      'Qty From': s.quantity_from,
      'Qty To': s.quantity_to >= 999999 ? '+' : s.quantity_to,
      'Unit': s.unit,
      'Price': s.price,
      'Currency': s.currency,
      'Updated': formatDate(s.updated_at),
    }));

    const { utils, writeFile } = await import('xlsx');
    const ws = utils.json_to_sheet(rows);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, 'Price Master');
    writeFile(wb, 'price_master.xlsx');
  }

  return (
    <div className="space-y-4">
      <div className="page-header">
        <div>
          <h1 className="page-title">Price Master</h1>
          <p className="text-sm text-surface-500 mt-0.5">Searchable slab-based pricing for all products</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={exportExcel} className="btn btn-secondary btn-sm">
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          <label className="btn btn-primary btn-sm cursor-pointer">
            <Upload className="w-3.5 h-3.5" /> Import Excel
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileSelect}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Import preview */}
      {importing && parseResult && (
        <div className="card border-primary-200 bg-primary-50/30">
          <div className="flex items-center justify-between px-5 py-3 border-b border-primary-100">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-primary-600" />
              <h3 className="text-sm font-semibold text-primary-800">Import Preview</h3>
            </div>
            <button onClick={() => { setImporting(false); setParseResult(null); }} className="p-1 text-surface-400 hover:text-surface-600 rounded">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-5 space-y-4">
            {/* Detection summary */}
            <div className="flex items-center gap-4 text-xs text-surface-600 bg-white rounded-lg px-3 py-2 border border-surface-200">
              <span>Header row: <strong>Row {parseResult.headerRowIndex + 1}</strong></span>
              <span className="text-surface-300">|</span>
              <span>Skipped: <strong>{parseResult.skippedRows}</strong> title rows</span>
              <span className="text-surface-300">|</span>
              <span>Found: <strong>{parseResult.rows.length}</strong> products</span>
              <span className="text-surface-300">|</span>
              <span className="text-green-600 font-medium">{parseResult.totalSlabs} price slabs</span>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-medium text-surface-600 mb-2">Product Columns</p>
                <div className="flex flex-wrap gap-1.5">
                  {parseResult.productColumns.map((col, i) => (
                    <span key={i} className="px-2 py-0.5 bg-white border border-surface-200 text-surface-600 rounded text-xs">
                      {col.header}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-surface-600 mb-2">Auto-Detected Slab Columns</p>
                <div className="flex flex-wrap gap-1.5">
                  {parseResult.slabColumns.map((col, i) => (
                    <span key={i} className="px-2 py-0.5 bg-green-50 border border-green-200 text-green-700 rounded text-xs font-mono">
                      {col.header} ({col.quantityFrom}–{col.quantityTo} {col.unit})
                    </span>
                  ))}
                  {parseResult.slabColumns.length === 0 && (
                    <span className="text-xs text-amber-600">No slab columns detected</span>
                  )}
                </div>
              </div>
            </div>
            <div className="overflow-x-auto border border-surface-200 rounded-lg">
              <table className="sheet-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>CAS</th>
                    {parseResult.slabColumns.map((col, i) => (
                      <th key={i} className="bg-green-50 text-green-700">{col.header}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parseResult.rows.slice(0, 8).map((row, i) => (
                    <tr key={i}>
                      <td className="font-medium">{row.product_name}</td>
                      <td className="font-mono text-xs">{row.cas_number || '-'}</td>
                      {parseResult.slabColumns.map((col, j) => {
                        const slab = row.slabs.find(s => s.quantity_from === col.quantityFrom && s.quantity_to === col.quantityTo);
                        return <td key={j} className="font-mono text-xs text-right">{slab ? formatCurrency(slab.price) : '-'}</td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-surface-500">
                {parseResult.rows.length} products, {parseResult.totalSlabs} slabs
              </p>
              <div className="flex items-center gap-2">
                <button onClick={() => { setImporting(false); setParseResult(null); }} className="btn btn-secondary btn-sm">Cancel</button>
                <button onClick={confirmImport} disabled={savingImport || parseResult.rows.length === 0} className="btn btn-primary btn-sm">
                  {savingImport ? (
                    <>{importProgress.current}/{importProgress.total}</>
                  ) : 'Confirm Import'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-surface-400" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search by product name or CAS number..."
          className="form-input pl-9"
        />
      </div>

      {/* Pricing table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="sheet-table">
            <thead>
              <tr>
                <th>Product Name</th>
                <th>CAS Number</th>
                <th>From (kg)</th>
                <th>To (kg)</th>
                <th>Unit</th>
                <th>Price</th>
                <th>Updated</th>
                <th className="w-16">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="py-12 text-center text-surface-400">Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={8} className="py-12 text-center text-surface-400">
                  {search ? 'No pricing found' : (
                    <div className="space-y-2">
                      <p>No pricing slabs yet.</p>
                      <label className="btn btn-primary btn-sm cursor-pointer inline-flex">
                        <Upload className="w-3.5 h-3.5" /> Upload Excel with slab columns
                        <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={handleFileSelect} className="hidden" />
                      </label>
                    </div>
                  )}
                </td></tr>
              ) : rows.map(row => (
                <tr key={row.slabId}>
                  <td className="font-medium text-surface-900">{row.productName}</td>
                  <td>
                    <span className="font-mono text-xs text-surface-600 bg-surface-50 px-2 py-0.5 rounded border border-surface-200">
                      {row.casNumber || '-'}
                    </span>
                  </td>
                  <td className="font-mono text-sm">{row.quantityFrom}</td>
                  <td className="font-mono text-sm">{row.quantityTo >= 999999 ? '+' : row.quantityTo}</td>
                  <td className="text-sm">{row.unit}</td>
                  <td>
                    {editingSlabId === row.slabId ? (
                      <div className="flex items-center gap-1">
                        <input
                          value={editPrice}
                          onChange={e => setEditPrice(e.target.value)}
                          className="cell-input font-mono text-right w-24"
                          type="number"
                          step="0.01"
                          autoFocus
                          onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') cancelEdit(); }}
                        />
                        <button onClick={saveEdit} className="p-0.5 text-green-600 hover:bg-green-50 rounded">
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={cancelEdit} className="p-0.5 text-surface-400 hover:bg-surface-50 rounded">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <span
                        className="font-medium cursor-pointer hover:text-primary-600 hover:underline"
                        onClick={() => startEdit(row)}
                        title="Click to edit price"
                      >
                        {formatCurrency(row.price, row.currency)}
                      </span>
                    )}
                  </td>
                  <td className="text-surface-400 text-xs">{formatDate(row.updatedAt)}</td>
                  <td>
                    <div className="flex items-center gap-1">
                      <button onClick={() => startEdit(row)} className="p-1 text-surface-400 hover:text-primary-600 rounded">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => setDeleteId(row.slabId)} className="p-1 text-surface-400 hover:text-red-600 rounded">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {rows.length > PAGE_SIZE && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-surface-100">
            <p className="text-xs text-surface-500">
              Page {page + 1}
            </p>
            <div className="flex items-center gap-1">
              <button disabled={page === 0} onClick={() => setPage(p => p - 1)} className="btn btn-secondary btn-xs disabled:opacity-40">Prev</button>
              <button onClick={() => setPage(p => p + 1)} className="btn btn-secondary btn-xs">Next</button>
            </div>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Price Slab"
        message="This price slab will be permanently deleted."
      />
    </div>
  );
}
