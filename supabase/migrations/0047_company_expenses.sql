-- Company Expenses Tracker Table
create table if not exists public.company_expenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  title text not null,
  category text not null default 'Other',
  amount numeric(12,2) not null default 0.00,
  expense_date date not null default current_date,
  payment_method text not null default 'Bank Transfer',
  status text not null default 'Paid',
  receipt_url text,
  notes text,
  created_by_id uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index for multi-tenant querying
create index if not exists idx_company_expenses_company_date on public.company_expenses (company_id, expense_date desc);

-- Enable RLS
alter table public.company_expenses enable row level security;

-- Permissive policy for service role / RPC usage
create policy "company_expenses_admin_policy" on public.company_expenses
  for all using (true) with check (true);
