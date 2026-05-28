import { useEffect, useState } from 'react';
import {
  X, Printer, Download, Copy, Mail, CheckCircle
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Quotation, QuotationItem } from '../../lib/types';
import { buildQuotationHtml, downloadQuotationPdf, printQuotation } from '../../lib/quotationPdf';
import { statusBadgeClass, formatDate } from '../../lib/utils';
import EmailModal from './EmailModal';
import toast from 'react-hot-toast';

interface QuotationPreviewProps {
  quotationId: string;
  onClose: () => void;
}

const STATUSES = ['Draft', 'Sent', 'Follow-up Pending', 'Closed'] as const;

export default function QuotationPreview({ quotationId, onClose }: QuotationPreviewProps) {
  const [quotation, setQuotation] = useState<Quotation | null>(null);
  const [items, setItems] = useState<QuotationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [htmlContent, setHtmlContent] = useState('');
  const [emailOpen, setEmailOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);

  useEffect(() => {
    loadQuotation();
  }, [quotationId]);

  async function loadQuotation() {
    const [{ data: q }, { data: qItems }] = await Promise.all([
      supabase.from('quotations').select('*, company:companies(*, company_emails(*))').eq('id', quotationId).maybeSingle(),
      supabase.from('quotation_items').select('*').eq('quotation_id', quotationId).order('sort_order'),
    ]);

    if (q) {
      setQuotation(q as Quotation);
      setItems((qItems as QuotationItem[]) || []);
      setHtmlContent(buildQuotationHtml(q as Quotation, (qItems as QuotationItem[]) || []));
    }
    setLoading(false);
  }

  async function handleCopyHtml() {
    try {
      await navigator.clipboard.writeText(htmlContent);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast.success('HTML copied to clipboard');
    } catch {
      toast.error('Failed to copy');
    }
  }

  async function handleDownloadPdf() {
    if (!quotation) return;
    setPdfLoading(true);
    try {
      await downloadQuotationPdf(quotation, items);
    } catch {
      toast.error('PDF generation failed');
    } finally {
      setPdfLoading(false);
    }
  }

  async function handlePrint() {
    await printQuotation(htmlContent);
  }

  async function handleStatusChange(status: string) {
    if (!quotation) return;
    await supabase.from('quotations').update({ status }).eq('id', quotationId);
    setQuotation(q => q ? { ...q, status: status as Quotation['status'] } : null);
    toast.success(`Status updated to ${status}`);
  }

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
        <div className="bg-white rounded-xl p-8">
          <div className="w-8 h-8 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin mx-auto" />
        </div>
      </div>
    );
  }

  if (!quotation) return null;

  const company = quotation.company as { company_name: string; company_emails?: { email: string }[] } | undefined;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fade-in">
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <div className="relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl flex flex-col max-h-[95vh] animate-slide-in">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-surface-100">
          <div className="flex items-center gap-3">
            <div>
              <h2 className="text-base font-bold text-surface-900 font-mono">{quotation.quotation_number}</h2>
              <p className="text-xs text-surface-500">{company?.company_name} · {formatDate(quotation.created_at)}</p>
            </div>
            <span className={statusBadgeClass(quotation.status)}>{quotation.status}</span>
          </div>
          <button onClick={onClose} className="p-1.5 text-surface-400 hover:text-surface-600 hover:bg-surface-100 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex items-center gap-2 px-6 py-3 border-b border-surface-100 bg-surface-50 flex-wrap">
          <button onClick={handleCopyHtml} className="btn btn-secondary btn-sm">
            {copied ? <CheckCircle className="w-3.5 h-3.5 text-green-500" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied!' : 'Copy HTML'}
          </button>
          <button onClick={handleDownloadPdf} disabled={pdfLoading} className="btn btn-secondary btn-sm">
            {pdfLoading
              ? <span className="w-3.5 h-3.5 border-2 border-surface-300 border-t-surface-600 rounded-full animate-spin" />
              : <Download className="w-3.5 h-3.5" />
            }
            Download PDF
          </button>
          <button onClick={handlePrint} className="btn btn-secondary btn-sm">
            <Printer className="w-3.5 h-3.5" />
            Print
          </button>
          <button onClick={() => setEmailOpen(true)} className="btn btn-primary btn-sm">
            <Mail className="w-3.5 h-3.5" />
            Send Email
          </button>

          <div className="ml-auto flex items-center gap-2">
            <span className="text-xs text-surface-500">Status:</span>
            <select
              value={quotation.status}
              onChange={e => handleStatusChange(e.target.value)}
              className="text-xs border border-surface-200 rounded-lg px-2 py-1 bg-white text-surface-700 focus:outline-none focus:ring-1 focus:ring-primary-300"
            >
              {STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>

        {/* Two-panel layout */}
        <div className="flex-1 overflow-hidden flex">
          {/* Structured view */}
          <div className="w-1/3 border-r border-surface-100 overflow-y-auto p-5">
            <h3 className="text-xs font-semibold text-surface-500 uppercase tracking-wide mb-4">Quotation Details</h3>

            <div className="space-y-4">
              {/* Items */}
              {items.map((item) => (
                <div key={item.id} className="p-3 bg-surface-50 rounded-lg border border-surface-200">
                  <p className="text-sm font-semibold text-surface-900">{item.product_name}</p>
                  {item.cas_number && <p className="text-xs font-mono text-surface-400">{item.cas_number}</p>}
                  <div className="flex justify-between mt-2 text-xs">
                    <span className="text-surface-600">{item.quantity} {item.unit}</span>
                    <span className="font-medium text-surface-900">{item.currency} {item.rate.toLocaleString()} / {item.unit}</span>
                  </div>
                  <div className="text-xs text-surface-500 text-right mt-0.5">
                    Total: {item.currency} {item.total?.toLocaleString() || (item.quantity * item.rate).toLocaleString()}
                  </div>
                </div>
              ))}

              {/* Terms */}
              <div className="pt-3 border-t border-surface-200 space-y-2">
                {[
                  ['Payment Terms', quotation.payment_terms],
                  ['Lead Time', quotation.lead_time],
                  ['Incoterms', quotation.incoterms],
                  ['Tax', quotation.tax_info],
                  ['Validity', quotation.validity_date ? formatDate(quotation.validity_date) : '30 days'],
                ].map(([label, value]) => (
                  <div key={label} className="flex justify-between text-xs">
                    <span className="text-surface-500">{label}</span>
                    <span className="text-surface-700 font-medium text-right">{value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* HTML Preview */}
          <div className="flex-1 overflow-y-auto bg-gray-100 p-4">
            <div className="bg-white rounded-lg shadow-sm overflow-hidden">
              <iframe
                srcDoc={htmlContent}
                className="w-full min-h-96"
                style={{ height: '100%', minHeight: '500px', border: 'none' }}
                title="Quotation Preview"
              />
            </div>
          </div>
        </div>
      </div>

      {emailOpen && (
        <EmailModal
          quotation={quotation}
          htmlContent={htmlContent}
          onClose={() => setEmailOpen(false)}
          onSent={() => {
            setEmailOpen(false);
            handleStatusChange('Sent');
          }}
        />
      )}
    </div>
  );
}
