import { useState, useRef } from 'react';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle } from 'lucide-react';
import Modal from './Modal';
import toast from 'react-hot-toast';

interface ImportModalProps {
  open: boolean;
  onClose: () => void;
  onImport: (data: Record<string, string>[]) => Promise<{ success: number; errors: string[] }>;
  title: string;
  templateColumns: string[];
  templateExample: string[][];
}

export default function ImportModal({
  open, onClose, onImport, title, templateColumns, templateExample
}: ImportModalProps) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ success: number; errors: string[] } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    setResult(null);

    try {
      let data: Record<string, string>[] = [];

      if (file.name.endsWith('.csv')) {
        const { default: Papa } = await import('papaparse');
        const text = await file.text();
        const parsed = Papa.parse<Record<string, string>>(text, { header: true, skipEmptyLines: true });
        data = parsed.data;
      } else {
        const { read, utils } = await import('xlsx');
        const buffer = await file.arrayBuffer();
        const wb = read(buffer);
        const ws = wb.Sheets[wb.SheetNames[0]];
        data = utils.sheet_to_json<Record<string, string>>(ws, { defval: '' });
      }

      const res = await onImport(data);
      setResult(res);
      if (res.success > 0) toast.success(`Imported ${res.success} records`);
    } catch (err) {
      toast.error('Failed to parse file');
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function downloadTemplate() {
    const { utils, writeFile } = await import('xlsx');
    const ws = utils.aoa_to_sheet([templateColumns, ...templateExample]);
    const wb = utils.book_new();
    utils.book_append_sheet(wb, ws, 'Template');
    writeFile(wb, `${title.replace(/\s+/g, '_')}_template.xlsx`);
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Import ${title}`}
      size="md"
      footer={<button onClick={onClose} className="btn btn-secondary btn-sm">Close</button>}
    >
      <div className="space-y-4">
        {/* Drop zone */}
        <label className="block cursor-pointer">
          <div className="border-2 border-dashed border-surface-200 rounded-xl p-8 text-center hover:border-primary-300 hover:bg-primary-50/50 transition-colors">
            {loading ? (
              <div className="flex flex-col items-center gap-2">
                <div className="w-8 h-8 border-2 border-primary-300 border-t-primary-600 rounded-full animate-spin" />
                <p className="text-sm text-surface-500">Processing file...</p>
              </div>
            ) : (
              <>
                <Upload className="w-8 h-8 text-surface-400 mx-auto mb-2" />
                <p className="text-sm font-medium text-surface-700">Click to upload or drag &amp; drop</p>
                <p className="text-xs text-surface-400 mt-1">Excel (.xlsx) or CSV (.csv)</p>
              </>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv"
            onChange={handleFile}
            className="hidden"
            disabled={loading}
          />
        </label>

        {/* Template download */}
        <div className="flex items-center gap-2 p-3 bg-surface-50 rounded-lg">
          <FileSpreadsheet className="w-4 h-4 text-surface-500" />
          <span className="text-sm text-surface-600 flex-1">Download template with correct column format</span>
          <button
            onClick={downloadTemplate}
            className="btn btn-secondary btn-xs"
          >
            Template
          </button>
        </div>

        {/* Required columns */}
        <div>
          <p className="text-xs font-medium text-surface-600 mb-2">Required Columns:</p>
          <div className="flex flex-wrap gap-1.5">
            {templateColumns.map(col => (
              <span key={col} className="px-2 py-0.5 bg-surface-100 text-surface-600 rounded text-xs font-mono">
                {col}
              </span>
            ))}
          </div>
        </div>

        {/* Result */}
        {result && (
          <div className="space-y-2">
            {result.success > 0 && (
              <div className="flex items-center gap-2 text-green-700 bg-green-50 rounded-lg p-3">
                <CheckCircle className="w-4 h-4" />
                <span className="text-sm">{result.success} records imported successfully</span>
              </div>
            )}
            {result.errors.length > 0 && (
              <div className="bg-red-50 rounded-lg p-3">
                <div className="flex items-center gap-2 text-red-700 mb-1">
                  <AlertCircle className="w-4 h-4" />
                  <span className="text-sm font-medium">{result.errors.length} errors</span>
                </div>
                <ul className="text-xs text-red-600 space-y-0.5 max-h-32 overflow-y-auto">
                  {result.errors.map((e, i) => <li key={i}>{e}</li>)}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
