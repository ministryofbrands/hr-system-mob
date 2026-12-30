-- Migration 0054: Fortune-500 Enterprise Financial Suite Tables

-- 1. Subsidiaries / Multi-Entity Table
create table if not exists public.subsidiaries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  name text not null,
  tax_registration_number text,
  country text default 'Sri Lanka',
  currency text default 'LKR',
  created_at timestamptz default now()
);

-- 2. Department Budgets & Spending Caps
create table if not exists public.department_budgets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  department text not null,
  monthly_budget_cap numeric(14,2) not null default 1000000.00,
  alert_threshold_percentage numeric(5,2) default 85.00,
  updated_at timestamptz default now(),
  constraint uq_dept_budget unique(company_id, department)
);

-- 3. Virtual Corporate Credit Cards
create table if not exists public.virtual_corporate_cards (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  cardholder_id uuid references public.users(id) on delete cascade,
  card_alias text not null,
  masked_card_number text default '•••• •••• •••• 4242',
  monthly_limit numeric(12,2) default 250000.00,
  current_month_spent numeric(12,2) default 0.00,
  status text default 'Active' check (status in ('Active', 'Frozen', 'Cancelled')),
  created_at timestamptz default now()
);

-- 4. ESOP Grants & Equity Compensation Cap Table
create table if not exists public.esop_grants (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  grant_date date default current_date,
  total_options_granted integer not null check (total_options_granted > 0),
  vested_options integer default 0,
  strike_price numeric(10,2) default 100.00,
  vesting_cliff_months integer default 12,
  vesting_period_months integer default 48,
  created_at timestamptz default now()
);

-- 5. Client & Project Activity-Based Costing (ABC) Profitability
create table if not exists public.project_profitability (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  project_name text not null,
  client_name text not null,
  contract_value numeric(14,2) not null default 0.00,
  labor_cost_allocated numeric(14,2) default 0.00,
  expenses_allocated numeric(14,2) default 0.00,
  status text default 'In Progress' check (status in ('In Progress', 'Completed', 'On Hold')),
  created_at timestamptz default now()
);

-- 6. Monthly Fiscal Book Closings
create table if not exists public.fiscal_book_closings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  year_month text not null, -- e.g. '2026-07'
  closed_by_id uuid references public.users(id),
  closed_at timestamptz default now(),
  total_payroll_outflow numeric(14,2) default 0.00,
  total_expenses numeric(14,2) default 0.00,
  total_sales_revenue numeric(14,2) default 0.00,
  constraint uq_fiscal_closing unique(company_id, year_month)
);
