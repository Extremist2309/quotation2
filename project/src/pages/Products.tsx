import { useEffect, useState, useCallback, useRef } from 'react';
import { Search, Upload, Download, Trash2, FileSpreadsheet, X, Eye } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { Product, PriceMaster } from '../lib/types';
import { formatCurrency, debounce, formatDate } from '../lib/utils';
import { parseExcelSheet, ParseResult, readFileAsSheetData } from '../lib/excelParser';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import toast from 'react-hot-toast';

export default function Products() {
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Excel import state
  const [importing, setImporting] = useState(false);
  const [parseResult, setParseResult] = useState<ParseResult | null>(null);
  const [savingImport, setSavingImport] = useState(false);
  const [importProgress, setImportProgress] = useState({ current: 0, total: 0 });
  const fileRef = useRef<HTMLInputElement>(null);

  // Detail view
  const [detailProduct, setDetailProduct] = useState<{ product: Product; slabs: PriceMaster[] } | null>(null);

  const PAGE_SIZE = 50;

  const loadProducts = useCallback(async (q: string, p: number) => {
    setLoading(true);
    let query = supabase
      .from('products')
      .select('*', { count: 'exact' })
      .order('product_name')
      .range(p * PAGE_SIZE, (p + 1) * PAGE_SIZE - 1);

    if (q.trim()) {
      query = query.or(`product_name.ilike.%${q.trim()}%,cas_number.ilike.%${q.trim()}%`);
    }

    const { data, count } = await query;
    setProducts((data as Product[]) || []);
    setTotal(count || 0);
    setLoading(false);
  }, []);

  const debouncedSearch = useCallback(
    debounce((q: string) => {
      setPage(0);
      loadProducts(q, 0);
    }, 300),
    [loadProducts]
  );

  useEffect(() => { loadProducts(search, page); }, [page]);
  useEffect(() => { debouncedSearch(search); }, [search]);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setImporting(true);
    setParseResult(null);

    try {
      // Read file as raw sheet data (2D array)
      const sheetData = await readFileAsSheetData(file);

      // Parse with intelligent header detection
      const result = parseExcelSheet(sheetData);

      setParseResult(result);

      if (result.rows.length === 0) {
        if (result.headerRowIndex === 0 && result.slabColumns.length === 0) {
          toast.error('Could not find header row. Ensure your sheet has column headers like "Product Name", "CAS No.", and quantity slabs like "101-250 Kg".');
        } else {
          toast.error(`Found ${result.slabColumns.length} slab columns but no valid product rows. Ensure products have names and prices.`);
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
    let successProducts = 0;
    let successSlabs = 0;
    const errors: string[] = [];
    const total = parseResult.rows.length;
    setImportProgress({ current: 0, total });

    for (let i = 0; i < parseResult.rows.length; i++) {
      const row = parseResult.rows[i];
      setImportProgress({ current: i + 1, total });

      try {
        // Upsert product by CAS number or name
        let productId: string;

        if (row.cas_number) {
          const { data: existing } = await supabase
            .from('products')
            .select('id')
            .eq('cas_number', row.cas_number)
            .maybeSingle();

          if (existing) {
            await supabase.from('products').update({
              product_name: row.product_name,
              end_use_api_name: row.end_use_api_name,
              category: row.category,
              remarks: row.remarks,
            }).eq('id', existing.id);
            productId = existing.id;
          } else {
            const { data: inserted } = await supabase.from('products').insert({
              product_name: row.product_name,
              cas_number: row.cas_number,
              end_use_api_name: row.end_use_api_name,
              category: row.category,
              remarks: row.remarks,
            }).select('id').single();
            productId = inserted!.id;
          }
        } else {
          const { data: existing } = await supabase
            .from('products')
            .select('id')
            .ilike('product_name', row.product_name)
            .maybeSingle();

          if (existing) {
            productId = existing.id;
          } else {
            const { data: inserted } = await supabase.from('products').insert({
              product_name: row.product_name,
              cas_number: row.cas_number || '',
              end_use_api_name: row.end_use_api_name,
              category: row.category,
              remarks: row.remarks,
            }).select('id').single();
            productId = inserted!.id;
          }
        }

        successProducts++;

        // Insert slabs - replace existing for this product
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
          else errors.push(`${row.product_name}: slab error — ${error.message}`);
        }
      } catch (e: unknown) {
        errors.push(`${row.product_name}: ${e instanceof Error ? e.message : 'Error'}`);
      }
    }

    setSavingImport(false);
    setParseResult(null);
    setImporting(false);

    toast.success(`${successProducts} products, ${successSlabs} price slabs imported`);
    if (errors.length > 0) {
      console.warn('Import errors:', errors);
    }
    loadProducts(search, page);
  }

  async function handleDelete() {
    if (!deleteId) return;
    setDeleting(true);
    try {
      await supabase.from('products').delete().eq('id', deleteId);
      toast.success('Product deleted');
      setDeleteId(null);
      loadProducts(search, page);
    } catch {
      toast.error('Failed to delete');
    } finally {
      setDeleting(false);
    }
  }

  async function exportExcel() {
    const { data } = await supabase.from('products').select('*').order('product_name');
    if (!data) return;

    const rows = (data as Product[]).map(p => ({
      'Product Name': p.product_name,
      'CAS Number': p.cas_number,
      'End Use / API': p.end_use_api_name,
      'Category': p.category,
      'Remarks': p.remarks,
      'Added': formatDate(p.created_at),
    }));

    const { utils, writeFile } = await import('xlsx');
    const ws = utils.json_to_sheet(rows);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, 'Products');
    writeFile(wb, 'products.xlsx');
  }

  async function viewDetail(product: Product) {
    const { data: slabs } = await supabase
      .from('price_master')
      .select('*')
      .eq('product_id', product.id)
      .order('quantity_from');
    setDetailProduct({ product, slabs: (slabs as PriceMaster[]) || [] });
  }

  const totalPages = Math.ceil(total / PAGE_SIZE);

  return (
    <div className="space-y-4">
      <div className="page-header">
        <div>
          <h1 className="page-title">Products & Pricing</h1>
          <p className="text-sm text-surface-500 mt-0.5">{total} products in master list</p>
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

      {/* Import preview panel */}
      {importing && parseResult && (
        <div className="card border-primary-200 bg-primary-50/30">
          <div className="flex items-center justify-between px-5 py-3 border-b border-primary-100">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-primary-600" />
              <h3 className="text-sm font-semibold text-primary-800">Import Preview</h3>
            </div>
            <button
              onClick={() => { setImporting(false); setParseResult(null); }}
              className="p-1 text-surface-400 hover:text-surface-600 rounded"
            >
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

            {/* Detected columns */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs font-medium text-surface-600 mb-2">Product Columns Detected</p>
                <div className="flex flex-wrap gap-1.5">
                  {parseResult.productColumns.length === 0 ? (
                    <span className="text-xs text-amber-600">No product columns detected</span>
                  ) : (
                    parseResult.productColumns.map((col, i) => (
                      <span key={i} className="px-2 py-0.5 bg-white border border-surface-200 text-surface-600 rounded text-xs">
                        {col.header} <span className="text-surface-400">→ {col.field}</span>
                      </span>
                    ))
                  )}
                </div>
              </div>
              <div>
                <p className="text-xs font-medium text-surface-600 mb-2">Quantity Slab Columns Auto-Detected</p>
                <div className="flex flex-wrap gap-1.5">
                  {parseResult.slabColumns.length === 0 ? (
                    <span className="text-xs text-amber-600">No slab columns detected. Prices will need manual entry.</span>
                  ) : (
                    parseResult.slabColumns.map((col, i) => (
                      <span key={i} className="px-2 py-0.5 bg-green-50 border border-green-200 text-green-700 rounded text-xs font-mono">
                        {col.header} <span className="text-green-500">({col.quantityFrom}–{col.quantityTo >= 999999 ? '+' : col.quantityTo} {col.unit})</span>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Preview table */}
            <div>
              <p className="text-xs font-medium text-surface-600 mb-2">
                Preview ({parseResult.rows.length} products, {parseResult.totalSlabs} price slabs)
              </p>
              <div className="overflow-x-auto border border-surface-200 rounded-lg">
                <table className="sheet-table">
                  <thead>
                    <tr>
                      <th>Product Name</th>
                      <th>CAS Number</th>
                      <th>End Use / API</th>
                      {parseResult.slabColumns.slice(0, 8).map((col, i) => (
                        <th key={i} className="bg-green-50 text-green-700 whitespace-nowrap">{col.header}</th>
                      ))}
                      {parseResult.slabColumns.length > 8 && (
                        <th className="bg-green-50 text-green-700">+{parseResult.slabColumns.length - 8} more</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {parseResult.rows.slice(0, 8).map((row, i) => (
                      <tr key={i}>
                        <td className="font-medium">{row.product_name}</td>
                        <td className="font-mono text-xs">{row.cas_number || '-'}</td>
                        <td className="text-xs text-surface-600">{row.end_use_api_name || '-'}</td>
                        {parseResult.slabColumns.slice(0, 8).map((col, j) => {
                          const slab = row.slabs.find(
                            s => Math.abs(s.quantity_from - col.quantityFrom) < 0.01 && Math.abs(s.quantity_to - col.quantityTo) < 0.01
                          );
                          return (
                            <td key={j} className="font-mono text-xs text-right">
                              {slab ? formatCurrency(slab.price) : '-'}
                            </td>
                          );
                        })}
                        {parseResult.slabColumns.length > 8 && (
                          <td className="text-xs text-surface-400">{row.slabs.length} slabs</td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {parseResult.rows.length > 8 && (
                  <p className="text-xs text-surface-400 px-3 py-2 border-t border-surface-100">
                    Showing first 8 of {parseResult.rows.length} products
                  </p>
                )}
              </div>
            </div>

            {/* Import actions */}
            <div className="flex items-center justify-between pt-2">
              <p className="text-xs text-surface-500">
                {parseResult.rows.length} products with {parseResult.totalSlabs} price slabs will be imported.
                Existing products (by CAS number or name) will be updated.
              </p>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => { setImporting(false); setParseResult(null); }}
                  className="btn btn-secondary btn-sm"
                >Cancel</button>
                <button
                  onClick={confirmImport}
                  disabled={savingImport || parseResult.rows.length === 0}
                  className="btn btn-primary btn-sm"
                >
                  {savingImport ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      {importProgress.current}/{importProgress.total}
                    </>
                  ) : (
                    <>Confirm Import</>
                  )}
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
          placeholder="Search by name or CAS number..."
          className="form-input pl-9"
        />
      </div>

      {/* Spreadsheet-style product table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="sheet-table">
            <thead>
              <tr>
                <th>Product Name</th>
                <th>CAS Number</th>
                <th>Category</th>
                <th>End Use / API</th>
                <th className="w-20">View</th>
                <th className="w-10"></th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="py-12 text-center text-surface-400">Loading...</td></tr>
              ) : products.length === 0 ? (
                <tr><td colSpan={6} className="py-12 text-center text-surface-400">
                  {search ? 'No products found' : (
                    <div className="space-y-2">
                      <p>No products yet.</p>
                      <label className="btn btn-primary btn-sm cursor-pointer inline-flex">
                        <Upload className="w-3.5 h-3.5" /> Upload your Excel file
                        <input
                          ref={fileRef}
                          type="file"
                          accept=".xlsx,.xls,.csv"
                          onChange={handleFileSelect}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}
                </td></tr>
              ) : products.map(product => (
                <tr key={product.id}>
                  <td>
                    <div className="font-medium text-surface-900">{product.product_name}</div>
                  </td>
                  <td>
                    <span className="font-mono text-xs text-surface-600 bg-surface-50 px-2 py-0.5 rounded border border-surface-200">
                      {product.cas_number || '-'}
                    </span>
                  </td>
                  <td className="text-surface-600 text-sm">{product.category || '-'}</td>
                  <td className="text-surface-600 text-sm">{product.end_use_api_name || '-'}</td>
                  <td>
                    <button
                      onClick={() => viewDetail(product)}
                      className="p-1 text-surface-400 hover:text-primary-600 hover:bg-primary-50 rounded"
                      title="View pricing slabs"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                  </td>
                  <td>
                    <button
                      onClick={() => setDeleteId(product.id)}
                      className="p-1 text-surface-400 hover:text-red-600 hover:bg-red-50 rounded"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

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

      {/* Product detail drawer */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/30" onClick={() => setDetailProduct(null)} />
          <div className="relative w-full max-w-lg bg-white shadow-xl h-full overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-surface-200 px-5 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-surface-900">{detailProduct.product.product_name}</h3>
                {detailProduct.product.cas_number && (
                  <p className="text-xs font-mono text-surface-500">{detailProduct.product.cas_number}</p>
                )}
              </div>
              <button onClick={() => setDetailProduct(null)} className="p-1 text-surface-400 hover:text-surface-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {detailProduct.product.end_use_api_name && (
                <div>
                  <p className="text-xs text-surface-500">End Use / API</p>
                  <p className="text-sm text-surface-800">{detailProduct.product.end_use_api_name}</p>
                </div>
              )}
              {detailProduct.product.category && (
                <div>
                  <p className="text-xs text-surface-500">Category</p>
                  <p className="text-sm text-surface-800">{detailProduct.product.category}</p>
                </div>
              )}

              <div>
                <h4 className="text-xs font-medium text-surface-600 mb-2">Price Slabs</h4>
                {detailProduct.slabs.length === 0 ? (
                  <div className="p-4 bg-surface-50 rounded-lg text-center">
                    <p className="text-sm text-surface-400">No pricing slabs configured.</p>
                    <p className="text-xs text-surface-400 mt-1">Import your Excel master sheet to auto-populate pricing.</p>
                  </div>
                ) : (
                  <table className="sheet-table">
                    <thead>
                      <tr>
                        <th>From</th>
                        <th>To</th>
                        <th>Unit</th>
                        <th>Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detailProduct.slabs.map(slab => (
                        <tr key={slab.id}>
                          <td className="font-mono text-sm">{slab.quantity_from}</td>
                          <td className="font-mono text-sm">{slab.quantity_to >= 999999 ? '+' : slab.quantity_to}</td>
                          <td className="text-sm">{slab.unit}</td>
                          <td className="font-medium">{formatCurrency(slab.price, slab.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteId}
        onClose={() => setDeleteId(null)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Product"
        message="This will delete the product and all its pricing slabs. This cannot be undone."
      />
    </div>
  );
}
