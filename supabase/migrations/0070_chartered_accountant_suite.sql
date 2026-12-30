-- Migration 0070: Chartered Accountant & Senior Audit Suite (IAS 16 Fixed Assets, IRD Tax Schedules, Trial Balance Lock, Budget Variance)

-- 1. Fixed Assets & Depreciation Register Table (IAS 16)
create table if not exists public.fixed_assets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  asset_code text not null,
  name text not null,
  category text not null default 'Office Equipment',
  purchase_date date not null default current_date,
  cost_price numeric(14,2) not null default 0.00,
  salvage_value numeric(14,2) not null default 0.00,
  useful_life_years int not null default 5,
  depreciation_method text not null default 'Straight-Line' check (depreciation_method in ('Straight-Line', 'Reducing Balance')),
  accumulated_depreciation numeric(14,2) not null default 0.00,
  net_book_value numeric(14,2) not null default 0.00,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 2. Hard Financial Period Close Lock Table
create table if not exists public.financial_period_locks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  period_key text not null, -- e.g. "2026-07"
  is_locked boolean not null default true,
  locked_by uuid references public.users(id) on delete set null,
  locked_at timestamptz default now(),
  constraint uq_period_lock_company unique(company_id, period_key)
);

-- 3. Departmental Budget Allocation & Variance Analysis Table
create table if not exists public.department_budgets (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  department text not null,
  fiscal_year int not null default 2026,
  quarter text not null default 'Q3',
  allocated_budget numeric(14,2) not null default 0.00,
  actual_spend numeric(14,2) not null default 0.00,
  created_at timestamptz default now(),
  constraint uq_dept_budget_period unique(company_id, department, fiscal_year, quarter)
);

-- RLS Policies
alter table public.fixed_assets enable row level security;
alter table public.financial_period_locks enable row level security;
alter table public.department_budgets enable row level security;

create policy "fixed_assets_policy" on public.fixed_assets for all using (true) with check (true);
create policy "financial_period_locks_policy" on public.financial_period_locks for all using (true) with check (true);
create policy "department_budgets_policy" on public.department_budgets for all using (true) with check (true);
