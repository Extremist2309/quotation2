import { supabase } from './supabase';
import { Company, Quotation, QuotationItem } from './types';
import { formatDate } from './utils';
import { sendEmail } from './emailService';
import { buildReminderEmailHtml } from './emailTemplates';

export interface ReminderEmailData {
  productName: string;
  quotationDate: string;
  quantity: string;
  companyName: string;
  recipientEmails: string[];
  quotationNumber: string;
}

export function formatReminderProducts(items: QuotationItem[]): Pick<ReminderEmailData, 'productName' | 'quantity'> {
  if (!items.length) {
    return { productName: 'the requested product', quantity: 'as quoted' };
  }
  return {
    productName: items.map(i => i.product_name).join(', '),
    quantity: items.map(i => `${i.quantity} ${i.unit}`).join(', '),
  };
}

export function buildReminderEmailBody(data: Pick<ReminderEmailData, 'productName' | 'quotationDate' | 'quantity'>): string {
  return `Dear Team,

Greetings from Life Chem Pharma!

We have extended an offer for ${data.productName} on date of ${data.quotationDate} for quantity ${data.quantity}.

We cordially invite your input on this matter and anticipate your forthcoming response with great enthusiasm.

Should you have any inquiries or require information, please do not hesitate to get in touch with us.

Regards,
Life Chem Pharma`;
}

export function getRecipientEmails(
  company: Company | undefined,
  emailLogRecipients?: string[] | null
): string[] {
  if (emailLogRecipients?.length) return emailLogRecipients;
  const emails = company?.company_emails || [];
  const primary = emails.filter(e => e.is_primary).map(e => e.email);
  if (primary.length) return primary;
  return emails.map(e => e.email);
}

export function getReminderEmailSubject(data: ReminderEmailData): string {
  return `Follow-up: Quotation ${data.quotationNumber}${data.companyName ? ` - ${data.companyName}` : ''}`;
}

export async function sendReminderEmail(data: ReminderEmailData): Promise<{ success: boolean; error?: string }> {
  const subject = getReminderEmailSubject(data);
  const text = buildReminderEmailBody(data);
  const html = buildReminderEmailHtml(data);

  return sendEmail({
    to: data.recipientEmails,
    subject,
    html,
    text,
  });
}

export async function fetchReminderEmailData(quotationId: string): Promise<ReminderEmailData> {
  const [{ data: quotation }, { data: items }, { data: emailLog }] = await Promise.all([
    supabase
      .from('quotations')
      .select('*, company:companies(*, company_emails(*))')
      .eq('id', quotationId)
      .single(),
    supabase
      .from('quotation_items')
      .select('*')
      .eq('quotation_id', quotationId)
      .order('sort_order'),
    supabase
      .from('email_logs')
      .select('sent_to')
      .eq('quotation_id', quotationId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (!quotation) throw new Error('Quotation not found');

  const q = quotation as Quotation;
  const company = q.company as Company | undefined;
  const { productName, quantity } = formatReminderProducts((items as QuotationItem[]) || []);

  return {
    productName,
    quantity,
    quotationDate: formatDate(q.created_at),
    companyName: company?.company_name || '',
    recipientEmails: getRecipientEmails(company, emailLog?.sent_to),
    quotationNumber: q.quotation_number,
  };
}
