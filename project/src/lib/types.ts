export interface Company {
  id: string;
  company_name: string;
  phone: string;
  address: string;
  notes: string;
  created_by?: string;
  created_at: string;
  company_emails?: CompanyEmail[];
}

export interface CompanyEmail {
  id: string;
  company_id: string;
  email: string;
  label: string;
  is_primary: boolean;
  created_at: string;
}

export interface Product {
  id: string;
  product_name: string;
  cas_number: string;
  end_use_api_name: string;
  category: string;
  remarks: string;
  created_at: string;
}

export interface PriceMaster {
  id: string;
  product_id: string;
  quantity_from: number;
  quantity_to: number;
  unit: string;
  price: number;
  currency: string;
  updated_at: string;
  product?: Product;
}

export type QuotationStatus = 'Draft' | 'Sent' | 'Follow-up Pending' | 'Closed';

export interface Quotation {
  id: string;
  quotation_number: string;
  company_id: string;
  created_by?: string;
  validity_date?: string;
  status: QuotationStatus;
  notes: string;
  payment_terms: string;
  lead_time: string;
  incoterms: string;
  tax_info: string;
  created_at: string;
  updated_at: string;
  company?: Company;
  quotation_items?: QuotationItem[];
}

export interface QuotationItem {
  id: string;
  quotation_id: string;
  product_id?: string;
  product_name: string;
  cas_number: string;
  quantity: number;
  unit: string;
  rate: number;
  currency: string;
  total: number;
  sort_order: number;
  created_at: string;
  product?: Product;
}

export interface Reminder {
  id: string;
  quotation_id: string;
  reminder_date: string;
  notes: string;
  sent_at?: string;
  created_by?: string;
  created_at: string;
  quotation?: Quotation;
}

export interface EmailLog {
  id: string;
  quotation_id?: string;
  sent_to: string[];
  subject: string;
  body: string;
  status: string;
  sent_at: string;
  created_by?: string;
}

// Row types for the quotation input form
export interface QuotationRow {
  id: string;
  company_id: string;
  company_name: string;
  selected_emails: string[];
  product_id: string;
  product_name: string;
  cas_number: string;
  quantity: string;
  unit: string;
  price_per_kg: string;
  matched_slab?: PriceMaster;
}

export interface DashboardStats {
  total_quotations: number;
  sent_today: number;
  pending_followups: number;
  overdue_reminders: number;
  total_companies: number;
  total_products: number;
}
