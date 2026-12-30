-- Migration 0052: Add accountant and head_of_sales roles, petty cash floats, employee loans, and sales deals tables

-- 1. Update public.users role check constraint
do $$
begin
  alter table public.users drop constraint if exists users_role_check;
exception
  when undefined_object then null;
end $$;

alter table public.users
  add constraint users_role_check
  check (role in ('super_admin', 'system_admin', 'hr_director', 'hr_admin', 'employee', 'accountant', 'head_of_sales'));

-- 2. Create petty cash floats table
create table if not exists public.petty_cash_floats (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  vault_name text not null default 'Main HQ Cash Vault',
  float_limit numeric(12,2) not null default 100000.00,
  current_balance numeric(12,2) not null default 100000.00,
  last_replenished_at timestamptz default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Create employee loans & advance deductions table
create table if not exists public.employee_loans (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  loan_title text not null,
  total_amount numeric(12,2) not null default 0.00,
  monthly_emi numeric(12,2) not null default 0.00,
  remaining_balance numeric(12,2) not null default 0.00,
  status text not null default 'Active' check (status in ('Active', 'Completed', 'On Hold')),
  issued_at date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 4. Create sales & revenue deals table
create table if not exists public.sales_deals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  sales_rep_id uuid not null references public.users(id) on delete cascade,
  client_name text not null,
  deal_title text not null,
  deal_value numeric(12,2) not null default 0.00,
  commission_percentage numeric(5,2) not null default 5.00,
  commission_amount numeric(12,2) not null default 0.00,
  deal_date date not null default current_date,
  status text not null default 'Approved' check (status in ('Pending', 'Approved', 'Paid in Payroll', 'Cancelled')),
  notes text,
  logged_by_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable RLS & permissive policies
alter table public.petty_cash_floats enable row level security;
alter table public.employee_loans enable row level security;
alter table public.sales_deals enable row level security;

create policy "petty_cash_floats_policy" on public.petty_cash_floats for all using (true) with check (true);
create policy "employee_loans_policy" on public.employee_loans for all using (true) with check (true);
create policy "sales_deals_policy" on public.sales_deals for all using (true) with check (true);
