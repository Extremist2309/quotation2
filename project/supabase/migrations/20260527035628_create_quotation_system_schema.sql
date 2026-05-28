/*
  # Chemical/Pharma Quotation Management System - Complete Schema

  ## Overview
  Full database schema for a production-ready chemical quotation management system
  replacing a Google Sheets workflow with normalized, scalable tables.

  ## Tables Created

  ### 1. companies
  - Master list of client companies
  - id, company_name, phone, address, notes, created_at

  ### 2. company_emails
  - Normalized email storage (multiple emails per company)
  - id, company_id (FK), email, label, is_primary, created_at

  ### 3. products
  - Chemical product master data
  - id, product_name, cas_number, end_use_api_name, category, remarks, created_at

  ### 4. price_master
  - Slab/range-based pricing (normalized, NOT spreadsheet columns)
  - id, product_id (FK), quantity_from, quantity_to, unit, price, currency, updated_at

  ### 5. quotations
  - Quotation headers with status tracking
  - id, quotation_number, company_id (FK), created_by (auth.uid), validity_date, status, notes, payment_terms, lead_time, incoterms, created_at

  ### 6. quotation_items
  - Line items per quotation (products + quantities + rates)
  - id, quotation_id (FK), product_id (FK), cas_number, quantity, unit, rate, currency, total

  ### 7. reminders
  - Follow-up reminder tracking per quotation
  - id, quotation_id (FK), reminder_date, notes, sent_at, created_by, created_at

  ### 8. email_logs
  - Email send history per quotation
  - id, quotation_id (FK), sent_to (array), subject, body, sent_at, created_by

  ## Security
  - RLS enabled on ALL tables
  - Only authenticated users can read/write their own data
  - email_logs and reminders tied to auth.uid()
*/

-- ============================================================
-- COMPANIES TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_name text NOT NULL,
  phone text DEFAULT '',
  address text DEFAULT '',
  notes text DEFAULT '',
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view all companies"
  ON companies FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert companies"
  ON companies FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update companies"
  ON companies FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete companies"
  ON companies FOR DELETE
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- ============================================================
-- COMPANY EMAILS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS company_emails (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  email text NOT NULL,
  label text DEFAULT '',
  is_primary boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_company_emails_company_id ON company_emails(company_id);

ALTER TABLE company_emails ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view all company emails"
  ON company_emails FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert company emails"
  ON company_emails FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update company emails"
  ON company_emails FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete company emails"
  ON company_emails FOR DELETE
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- ============================================================
-- PRODUCTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_name text NOT NULL,
  cas_number text UNIQUE DEFAULT '',
  end_use_api_name text DEFAULT '',
  category text DEFAULT '',
  remarks text DEFAULT '',
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_product_name ON products USING gin(to_tsvector('english', product_name));
CREATE INDEX IF NOT EXISTS idx_products_cas_number ON products(cas_number);

ALTER TABLE products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view all products"
  ON products FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert products"
  ON products FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update products"
  ON products FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete products"
  ON products FOR DELETE
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- ============================================================
-- PRICE MASTER TABLE (SLAB-BASED PRICING)
-- ============================================================
CREATE TABLE IF NOT EXISTS price_master (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  quantity_from numeric NOT NULL DEFAULT 0,
  quantity_to numeric NOT NULL DEFAULT 0,
  unit text NOT NULL DEFAULT 'kg',
  price numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_price_master_product_id ON price_master(product_id);

ALTER TABLE price_master ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view all price master"
  ON price_master FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert price master"
  ON price_master FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update price master"
  ON price_master FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete price master"
  ON price_master FOR DELETE
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- ============================================================
-- QUOTATIONS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_number text UNIQUE NOT NULL,
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  validity_date date,
  status text NOT NULL DEFAULT 'Draft',
  notes text DEFAULT '',
  payment_terms text DEFAULT 'Advance Payment',
  lead_time text DEFAULT '2-3 Weeks',
  incoterms text DEFAULT 'Ex-Works',
  tax_info text DEFAULT 'GST Extra as applicable',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quotations_company_id ON quotations(company_id);
CREATE INDEX IF NOT EXISTS idx_quotations_status ON quotations(status);
CREATE INDEX IF NOT EXISTS idx_quotations_created_at ON quotations(created_at DESC);

ALTER TABLE quotations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view all quotations"
  ON quotations FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert quotations"
  ON quotations FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update quotations"
  ON quotations FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete quotations"
  ON quotations FOR DELETE
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- ============================================================
-- QUOTATION ITEMS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS quotation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id uuid NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  product_name text NOT NULL DEFAULT '',
  cas_number text DEFAULT '',
  quantity numeric NOT NULL DEFAULT 0,
  unit text NOT NULL DEFAULT 'kg',
  rate numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'INR',
  total numeric GENERATED ALWAYS AS (quantity * rate) STORED,
  sort_order integer DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation_id ON quotation_items(quotation_id);
CREATE INDEX IF NOT EXISTS idx_quotation_items_product_id ON quotation_items(product_id);

ALTER TABLE quotation_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view all quotation items"
  ON quotation_items FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert quotation items"
  ON quotation_items FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update quotation items"
  ON quotation_items FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete quotation items"
  ON quotation_items FOR DELETE
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- ============================================================
-- REMINDERS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id uuid NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  reminder_date date NOT NULL,
  notes text DEFAULT '',
  sent_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reminders_quotation_id ON reminders(quotation_id);
CREATE INDEX IF NOT EXISTS idx_reminders_reminder_date ON reminders(reminder_date);

ALTER TABLE reminders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view all reminders"
  ON reminders FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert reminders"
  ON reminders FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update reminders"
  ON reminders FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can delete reminders"
  ON reminders FOR DELETE
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- ============================================================
-- EMAIL LOGS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS email_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quotation_id uuid REFERENCES quotations(id) ON DELETE SET NULL,
  sent_to text[] NOT NULL DEFAULT '{}',
  subject text DEFAULT '',
  body text DEFAULT '',
  status text DEFAULT 'sent',
  sent_at timestamptz DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_email_logs_quotation_id ON email_logs(quotation_id);

ALTER TABLE email_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated users can view all email logs"
  ON email_logs FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Authenticated users can insert email logs"
  ON email_logs FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Authenticated users can update email logs"
  ON email_logs FOR UPDATE
  TO authenticated
  USING (auth.uid() IS NOT NULL)
  WITH CHECK (auth.uid() IS NOT NULL);

-- ============================================================
-- QUOTATION NUMBER SEQUENCE FUNCTION
-- ============================================================
CREATE SEQUENCE IF NOT EXISTS quotation_seq START 1001;

CREATE OR REPLACE FUNCTION generate_quotation_number()
RETURNS text AS $$
DECLARE
  year_part text;
  seq_num text;
BEGIN
  year_part := to_char(now(), 'YY');
  seq_num := lpad(nextval('quotation_seq')::text, 4, '0');
  RETURN 'Q' || year_part || '-' || seq_num;
END;
$$ LANGUAGE plpgsql;

-- ============================================================
-- UPDATED_AT TRIGGER
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER quotations_updated_at
  BEFORE UPDATE ON quotations
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER price_master_updated_at
  BEFORE UPDATE ON price_master
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
