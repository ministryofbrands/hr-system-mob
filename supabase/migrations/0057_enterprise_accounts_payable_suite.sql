-- ====================================================================
-- MOB HR ENTERPRISE ACCOUNTS PAYABLE & FINANCE MODULE SUITE
-- Migration: 0057_enterprise_accounts_payable_suite.sql
-- Description: Complete Accounts Payable workflow (Vendors, Purchase
-- Requests, Purchase Orders, Goods Receipts, Invoices, 3-Way Match,
-- Payment Proposals, Payment Batches, Credit/Debit Notes, AP Aging).
-- ====================================================================

-- 1. Vendors Master Directory
create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  vendor_code varchar(50) not null,
  legal_name varchar(200) not null,
  display_name varchar(200),
  vendor_type varchar(50) default 'Supplier',
  reg_number varchar(100),
  vat_tax_number varchar(100),
  contact_person varchar(100),
  email varchar(150),
  phone varchar(50),
  address text,
  country varchar(100) default 'Sri Lanka',
  bank_name varchar(100),
  bank_branch varchar(100),
  account_number varchar(50),
  payment_terms varchar(50) default 'Net 30', -- Immediate, Net 7, Net 15, Net 30, Net 45, Net 60
  currency varchar(10) default 'LKR',
  default_expense_account varchar(20) default '6000',
  default_payable_account varchar(20) default '2000',
  cost_center varchar(100),
  status varchar(30) default 'Under Review', -- Active, Inactive, Blocked, Under Review
  documents jsonb default '[]'::jsonb,
  notes text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(company_id, vendor_code)
);

create index if not exists idx_vendors_company_status on public.vendors(company_id, status);

-- 2. Purchase Requests
create table if not exists public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  request_no varchar(50) not null,
  requester_id uuid references public.users(id) on delete set null,
  department varchar(100),
  cost_center varchar(100),
  project varchar(100),
  vendor_id uuid references public.vendors(id) on delete set null,
  item_description text not null,
  quantity integer not null default 1,
  estimated_amount numeric(15,2) not null default 0,
  currency varchar(10) default 'LKR',
  required_date date,
  reason text,
  status varchar(30) default 'Draft', -- Draft, Submitted, Approved, Rejected
  notes text,
  attachments jsonb default '[]'::jsonb,
  created_at timestamptz default now()
);

-- 3. Purchase Orders
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  po_number varchar(50) not null,
  purchase_request_id uuid references public.purchase_requests(id) on delete set null,
  vendor_id uuid references public.vendors(id) on delete cascade,
  department varchar(100),
  cost_center varchar(100),
  project varchar(100),
  items_detail jsonb not null default '[]'::jsonb,
  quantity_total integer not null default 1,
  unit_price numeric(15,2) not null default 0,
  tax_amount numeric(15,2) default 0,
  discount_amount numeric(15,2) default 0,
  total_amount numeric(15,2) not null default 0,
  currency varchar(10) default 'LKR',
  payment_terms varchar(50) default 'Net 30',
  delivery_date date,
  delivery_location text,
  status varchar(30) default 'Approved', -- Draft, Submitted, Approved, Sent, Partially Received, Fully Received, Closed, Cancelled
  notes text,
  attachments jsonb default '[]'::jsonb,
  created_at timestamptz default now(),
  unique(company_id, po_number)
);

-- 4. Goods & Service Receipts
create table if not exists public.goods_receipts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  receipt_no varchar(50) not null,
  po_id uuid references public.purchase_orders(id) on delete cascade,
  vendor_id uuid references public.vendors(id) on delete cascade,
  receipt_date date not null default current_date,
  received_by_id uuid references public.users(id) on delete set null,
  quantity_received integer not null default 0,
  quantity_remaining integer not null default 0,
  receipt_type varchar(30) default 'Physical Goods', -- Physical Goods, Service Confirmation
  condition_notes text,
  attachments jsonb default '[]'::jsonb,
  created_at timestamptz default now()
);

-- 5. Vendor Invoices (3-Way Matching Engine & OCR)
create table if not exists public.vendor_invoices (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  invoice_number varchar(100) not null,
  vendor_id uuid references public.vendors(id) on delete cascade,
  po_id uuid references public.purchase_orders(id) on delete set null,
  receipt_id uuid references public.goods_receipts(id) on delete set null,
  invoice_date date not null default current_date,
  due_date date not null,
  currency varchar(10) default 'LKR',
  subtotal numeric(15,2) not null default 0,
  tax_amount numeric(15,2) default 0,
  discount_amount numeric(15,2) default 0,
  total_amount numeric(15,2) not null default 0,
  paid_amount numeric(15,2) default 0,
  payment_terms varchar(50) default 'Net 30',
  status varchar(30) default 'Approved', -- Draft, Submitted, Under Review, Matched, Mismatch, Approved, Scheduled, Partially Paid, Paid, Overdue, Disputed, Cancelled
  matching_status varchar(30) default 'MATCH_PASSED', -- MATCH_PASSED, MATCH_FAILED, PENDING_REVIEW
  matching_reason text,
  duplicate_flag boolean default false,
  ocr_confidence numeric(5,2) default 95.00,
  expense_account varchar(20) default '6000',
  cost_center varchar(100),
  project varchar(100),
  attachment_url text,
  journal_id uuid references public.journal_entries(id) on delete set null,
  created_at timestamptz default now(),
  unique(company_id, vendor_id, invoice_number)
);

create index if not exists idx_vendor_inv_status on public.vendor_invoices(company_id, status);

-- 6. AP Payment Batches & Payment Records
create table if not exists public.ap_payment_batches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  batch_no varchar(50) not null,
  total_amount numeric(15,2) not null default 0,
  invoice_count integer default 0,
  payment_method varchar(50) default 'Bank Transfer', -- Bank Transfer, Cash, Cheque
  bank_account varchar(50) default 'Commercial Bank (1010)',
  status varchar(30) default 'Approved', -- Draft, Review, Approved, Processing, Completed
  created_by_id uuid references public.users(id) on delete set null,
  approved_by_id uuid references public.users(id) on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.ap_payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  payment_no varchar(50) not null,
  batch_id uuid references public.ap_payment_batches(id) on delete set null,
  vendor_id uuid references public.vendors(id) on delete cascade,
  invoice_id uuid references public.vendor_invoices(id) on delete cascade,
  payment_date date not null default current_date,
  payment_method varchar(50) default 'Bank Transfer',
  bank_account varchar(50) default 'Commercial Bank (1010)',
  amount numeric(15,2) not null,
  reference_no varchar(100),
  journal_id uuid references public.journal_entries(id) on delete set null,
  created_by_id uuid references public.users(id) on delete set null,
  created_at timestamptz default now()
);

-- 7. Vendor Credit & Debit Notes
create table if not exists public.vendor_credit_debit_notes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  note_no varchar(50) not null,
  note_type varchar(20) not null, -- CREDIT_NOTE, DEBIT_NOTE
  vendor_id uuid references public.vendors(id) on delete cascade,
  invoice_id uuid references public.vendor_invoices(id) on delete set null,
  reason text not null,
  amount numeric(15,2) not null,
  tax_amount numeric(15,2) default 0,
  journal_id uuid references public.journal_entries(id) on delete set null,
  created_at timestamptz default now()
);

-- RLS Enablement
alter table public.vendors enable row level security;
alter table public.purchase_requests enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.goods_receipts enable row level security;
alter table public.vendor_invoices enable row level security;
alter table public.ap_payment_batches enable row level security;
alter table public.ap_payments enable row level security;
alter table public.vendor_credit_debit_notes enable row level security;

-- RLS Policies
create policy "vendors_company_isolation" on public.vendors
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "purchase_requests_company_isolation" on public.purchase_requests
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "purchase_orders_company_isolation" on public.purchase_orders
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "goods_receipts_company_isolation" on public.goods_receipts
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "vendor_invoices_company_isolation" on public.vendor_invoices
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "ap_payment_batches_company_isolation" on public.ap_payment_batches
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "ap_payments_company_isolation" on public.ap_payments
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "vendor_credit_notes_company_isolation" on public.vendor_credit_debit_notes
  for all using (company_id = (select company_id from public.users where id = auth.uid()));
