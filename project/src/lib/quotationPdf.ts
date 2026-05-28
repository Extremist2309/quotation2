import { Quotation, QuotationItem } from './types';
import { formatDate, formatCurrency } from './utils';

export function buildQuotationHtml(quotation: Quotation, items: QuotationItem[]): string {
  const companyName = quotation.company?.company_name || '';
  const qNum = quotation.quotation_number;
  const date = formatDate(quotation.created_at);
  const validity = quotation.validity_date ? formatDate(quotation.validity_date) : '30 days from date';

  // Group items by product
  const grouped = groupItemsByProduct(items);

  const itemRows = grouped.map(group => {
    const quantities = group.items.map(i => `${i.quantity} ${i.unit}`).join(' | ');
    const rates = group.items.map(i =>
      `${formatCurrency(i.rate, i.currency)} per ${i.unit} for ${i.quantity} ${i.unit}`
    ).join('<br/>');

    return `
      <tr>
        <td class="label">Product Name</td>
        <td class="value">${escHtml(group.product_name)}</td>
      </tr>
      <tr>
        <td class="label">CAS No.</td>
        <td class="value">${escHtml(group.cas_number) || 'N/A'}</td>
      </tr>
      <tr>
        <td class="label">Quantity</td>
        <td class="value">${escHtml(quantities)}</td>
      </tr>
      <tr>
        <td class="label">Rate</td>
        <td class="value">${rates}</td>
      </tr>
      ${grouped.indexOf(group) < grouped.length - 1 ? '<tr><td colspan="2" class="divider"></td></tr>' : ''}
    `;
  }).join('');

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8"/>
<style>
  body { font-family: Arial, sans-serif; font-size: 13px; color: #1a1a1a; margin: 0; padding: 0; }
  .wrapper { max-width: 680px; margin: 0 auto; padding: 24px; }
  h2.heading { text-align: center; font-size: 18px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; margin-bottom: 4px; color: #1a1a1a; }
  .subtitle { text-align: center; font-size: 11px; color: #555; margin-bottom: 20px; }
  .meta { font-size: 12px; color: #333; margin-bottom: 16px; }
  .meta span { margin-right: 24px; }
  table.main { width: 100%; border-collapse: collapse; border: 1px solid #ccc; }
  table.main td { padding: 8px 12px; border-bottom: 1px solid #e0e0e0; vertical-align: top; }
  td.label { width: 35%; background: #f5f5f5; font-weight: 600; color: #444; white-space: nowrap; }
  td.value { color: #1a1a1a; }
  td.divider { background: #e8e8e8; padding: 2px 0; }
  .section-header { background: #1e3a8a; color: #fff; font-weight: 700; font-size: 13px; padding: 8px 12px; letter-spacing: 0.5px; }
  .terms { margin-top: 20px; }
  .terms h4 { font-size: 13px; font-weight: 700; color: #1a1a1a; margin-bottom: 8px; border-bottom: 1px solid #ccc; padding-bottom: 4px; }
  .terms-row { display: flex; gap: 24px; margin-top: 12px; }
  .terms-cell { flex: 1; }
  .terms-cell .key { font-size: 11px; font-weight: 600; color: #666; text-transform: uppercase; }
  .terms-cell .val { font-size: 13px; color: #1a1a1a; margin-top: 2px; }
  .footer { margin-top: 24px; font-size: 11px; color: #888; text-align: center; border-top: 1px solid #e0e0e0; padding-top: 12px; }
</style>
</head>
<body>
<div class="wrapper">
  <h2 class="heading">Best Quotation</h2>
  <div class="subtitle">Thank you for your enquiry. Please find below our best offer.</div>

  <div class="meta">
    <span><strong>Quotation No:</strong> ${escHtml(qNum)}</span>
    <span><strong>Date:</strong> ${escHtml(date)}</span>
    <span><strong>To:</strong> ${escHtml(companyName)}</span>
  </div>

  <table class="main">
    <tr><td colspan="2" class="section-header">Product Details</td></tr>
    ${itemRows}
    <tr><td colspan="2" class="section-header">Commercial Terms</td></tr>
    <tr>
      <td class="label">Payment Terms</td>
      <td class="value">${escHtml(quotation.payment_terms)}</td>
    </tr>
    <tr>
      <td class="label">Lead Time</td>
      <td class="value">${escHtml(quotation.lead_time)}</td>
    </tr>
    <tr>
      <td class="label">Incoterms</td>
      <td class="value">${escHtml(quotation.incoterms)}</td>
    </tr>
    <tr>
      <td class="label">Tax</td>
      <td class="value">${escHtml(quotation.tax_info)}</td>
    </tr>
    <tr>
      <td class="label">Validity</td>
      <td class="value">${escHtml(validity)}</td>
    </tr>
  </table>

  <div class="terms">
    <h4>Terms &amp; Conditions</h4>
    <p style="font-size:12px;color:#444;line-height:1.6;">
      1. Prices are subject to change without prior notice.<br/>
      2. Availability is subject to prior sale.<br/>
      3. Quality as per our standard specification.<br/>
      4. Above rates are exclusive of taxes.<br/>
      5. Orders once placed cannot be cancelled.
    </p>
  </div>

  ${quotation.notes ? `<p style="margin-top:12px;font-size:12px;color:#444;"><strong>Notes:</strong> ${escHtml(quotation.notes)}</p>` : ''}

  <div class="footer">
    This quotation is system-generated. For queries, please contact us.
  </div>
</div>
</body>
</html>`;
}

interface ProductGroup {
  product_name: string;
  cas_number: string;
  items: QuotationItem[];
}

function groupItemsByProduct(items: QuotationItem[]): ProductGroup[] {
  const map = new Map<string, ProductGroup>();
  for (const item of items) {
    const key = item.product_id || item.product_name;
    if (!map.has(key)) {
      map.set(key, { product_name: item.product_name, cas_number: item.cas_number, items: [] });
    }
    map.get(key)!.items.push(item);
  }
  return Array.from(map.values());
}

function escHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export async function printQuotation(html: string): Promise<void> {
  const win = window.open('', '_blank', 'width=800,height=600');
  if (!win) return;
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); win.close(); }, 500);
}

export async function downloadQuotationPdf(quotation: Quotation, items: QuotationItem[]): Promise<void> {
  const html = buildQuotationHtml(quotation, items);
  const { default: jsPDF } = await import('jspdf');
  const { default: html2canvas } = await import('html2canvas');

  const container = document.createElement('div');
  container.innerHTML = html;
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.style.width = '794px';
  document.body.appendChild(container);

  try {
    const canvas = await html2canvas(container, { scale: 2, useCORS: true });
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageWidth = 210;
    const pageHeight = (canvas.height * pageWidth) / canvas.width;
    pdf.addImage(imgData, 'PNG', 0, 0, pageWidth, pageHeight);
    pdf.save(`${quotation.quotation_number}.pdf`);
  } finally {
    document.body.removeChild(container);
  }
}
