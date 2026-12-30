-- ====================================================================
-- MOB HR ENTERPRISE FINANCIAL INTELLIGENCE PLATFORM SUITE
-- Migration: 0056_financial_intelligence_suite.sql
-- Description: Extends existing HR, Payroll, Expenses, Sales & Attendance
-- data with idempotent Financial Events, Bank Feed Reconciliation, Budgets,
-- Statutory Compliance Centers, Audit Dossiers, and CFO Intelligence.
-- ====================================================================

-- 1. Financial Events Log (Idempotent System Event Engine)
create table if not exists public.financial_events (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  event_type varchar(50) not null, -- PAYROLL_APPROVED, EXPENSE_APPROVED, INVOICE_CREATED, PAYMENT_RECEIVED, COMMISSION_APPROVED, BANK_RECONCILED, PERIOD_CLOSED, EMPLOYEE_OFFBOARDED
  reference_hash varchar(100) not null, -- Unique idempotency key to prevent double posting
  source_module varchar(50) not null, -- payroll, expenses, sales, attendance, onboarding, offboarding
  source_id varchar(100) not null, -- Reference ID of original HR/Sales/Expense record
  payload jsonb default '{}'::jsonb,
  journal_id uuid references public.journal_entries(id) on delete set null,
  processed_at timestamptz default now(),
  created_by_id uuid references public.users(id) on delete set null,
  created_at timestamptz default now(),
  unique(company_id, reference_hash)
);

create index if not exists idx_financial_events_company_type on public.financial_events(company_id, event_type);
create index if not exists idx_financial_events_source on public.financial_events(source_module, source_id);

-- 2. Bank Statement Feed Transactions (Bank Reconciliation Engine)
create table if not exists public.bank_statement_transactions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  bank_name varchar(100) not null,
  account_number varchar(50) not null,
  transaction_date date not null,
  description text not null,
  amount numeric(15,2) not null, -- Positive = Credit/Inflow, Negative = Debit/Outflow
  reference_no varchar(100),
  status varchar(30) default 'Unmatched', -- Unmatched, Matched, Discrepancy, Ignored
  matched_journal_id uuid references public.journal_entries(id) on delete set null,
  matched_at timestamptz,
  matched_by_id uuid references public.users(id) on delete set null,
  created_at timestamptz default now()
);

create index if not exists idx_bank_stmt_tx_company_status on public.bank_statement_transactions(company_id, status);

-- 3. Department & Category Financial Budgets
create table if not exists public.financial_budgets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  department varchar(100),
  category varchar(100) not null, -- Payroll, Travel & Fuel, Office Supplies, Software & IT, Marketing, etc.
  fiscal_year integer not null default extract(year from current_date),
  allocated_budget numeric(15,2) not null default 0,
  spent_amount numeric(15,2) not null default 0,
  warning_threshold_percentage numeric(5,2) default 85.00,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique(company_id, category, fiscal_year, department)
);

-- 4. Fiscal Financial Periods (Period Closing Engine)
create table if not exists public.financial_periods (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  period_name varchar(50) not null, -- e.g. "January 2026", "Q1 2026"
  start_date date not null,
  end_date date not null,
  status varchar(20) default 'Open', -- Open, Closed, Locked
  closed_at timestamptz,
  closed_by_id uuid references public.users(id) on delete set null,
  created_at timestamptz default now(),
  unique(company_id, period_name)
);

-- 5. ESOP / Equity Cap Table Grants
create table if not exists public.esop_cap_table (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  grant_date date not null default current_date,
  total_options_granted integer not null default 0,
  vested_options integer not null default 0,
  strike_price numeric(10,2) not null default 0,
  estimated_share_value numeric(10,2) not null default 0,
  vesting_schedule_months integer default 48,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 6. Financial Audit Inspection Dossiers (1-Click PDF/Excel Package Archives)
create table if not exists public.financial_audit_dossiers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  dossier_name varchar(150) not null,
  period_label varchar(50) not null,
  compliance_health_score integer default 95,
  summary_data jsonb not null default '{}'::jsonb,
  dossier_url text,
  generated_by_id uuid references public.users(id) on delete set null,
  created_at timestamptz default now()
);

-- RLS Enablement
alter table public.financial_events enable row level security;
alter table public.bank_statement_transactions enable row level security;
alter table public.financial_budgets enable row level security;
alter table public.financial_periods enable row level security;
alter table public.esop_cap_table enable row level security;
alter table public.financial_audit_dossiers enable row level security;

-- RLS Policies
create policy "financial_events_company_isolation" on public.financial_events
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "bank_stmt_company_isolation" on public.bank_statement_transactions
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "financial_budgets_company_isolation" on public.financial_budgets
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "financial_periods_company_isolation" on public.financial_periods
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "esop_cap_table_company_isolation" on public.esop_cap_table
  for all using (company_id = (select company_id from public.users where id = auth.uid()));

create policy "financial_audit_dossiers_company_isolation" on public.financial_audit_dossiers
  for all using (company_id = (select company_id from public.users where id = auth.uid()));
