-- Migration 0058: Accounts Payable Suite Enhancements & Configuration Tables

-- 1. AP Approval Thresholds Configuration
create table if not exists public.ap_approval_thresholds (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  threshold_name text not null, -- e.g. "Low Tier", "Medium Tier", "High Tier"
  max_amount numeric(15,2) not null,
  required_role text not null, -- "accountant", "finance_manager", "cfo"
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 2. PO Amendment Audit Log
create table if not exists public.po_amendment_audits (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  po_id uuid references public.purchase_orders(id) on delete cascade,
  amended_by_id uuid references public.users(id) on delete set null,
  previous_total numeric(15,2) not null,
  new_total numeric(15,2) not null,
  reason text not null,
  changes_summary jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

-- 3. Vendor Onboarding Verification Audit Log
create table if not exists public.vendor_onboarding_audits (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  vendor_id uuid references public.vendors(id) on delete cascade,
  action varchar(50) not null, -- FINANCE_REVIEW, DOCS_VERIFIED, BANK_VERIFIED, TAX_VERIFIED, APPROVED, BLOCKED, OVERRIDDEN
  performed_by_id uuid references public.users(id) on delete set null,
  notes text,
  created_at timestamptz default now()
);

-- Enable RLS
alter table public.ap_approval_thresholds enable row level security;
alter table public.po_amendment_audits enable row level security;
alter table public.vendor_onboarding_audits enable row level security;

-- Policies
create policy "ap_thresholds_company_isolation" on public.ap_approval_thresholds
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "po_amendment_audits_company_isolation" on public.po_amendment_audits
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "vendor_onboarding_audits_company_isolation" on public.vendor_onboarding_audits
  for all using (company_id = (select company_id from public.users where id = auth.uid()));
