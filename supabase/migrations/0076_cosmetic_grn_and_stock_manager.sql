-- Migration 0076: Add stock_manager role & Cosmetic Shop GRN (Goods Received Note) module

-- 1. Update public.users role check constraint to include 'stock_manager'
do $$
begin
  alter table public.users drop constraint if exists users_role_check;
exception
  when undefined_object then null;
end $$;

alter table public.users
  add constraint users_role_check
  check (role in ('super_admin', 'system_admin', 'hr_director', 'hr_admin', 'employee', 'accountant', 'head_of_sales', 'stock_manager'));

-- 2. Create cosmetic_grn_records table
create table if not exists public.cosmetic_grn_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  grn_number text not null,
  supplier_name text not null,
  order_number text,
  invoice_number text not null,
  product_id text not null,
  product_name text not null,
  category text not null default 'Cosmetics',
  boxes_count integer not null default 1,
  pieces_per_box integer not null default 1,
  total_pieces integer not null default 1,
  box_purchase_cost numeric(12,2) not null default 0.00,
  unit_cost numeric(12,2) not null default 0.00,
  retail_selling_price numeric(12,2) not null default 0.00,
  total_amount numeric(12,2) not null default 0.00,
  batch_number text,
  expiry_date date,
  status text not null default 'Accepted' check (status in ('Accepted', 'Pending Inspection', 'Damaged / Return', 'Rejected')),
  condition_notes text,
  received_by_id uuid references public.users(id) on delete set null,
  received_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Index for speedy lookups
create index if not exists idx_cosmetic_grn_company on public.cosmetic_grn_records(company_id);
create index if not exists idx_cosmetic_grn_number on public.cosmetic_grn_records(grn_number);
create index if not exists idx_cosmetic_grn_created_at on public.cosmetic_grn_records(created_at desc);

-- RLS
alter table public.cosmetic_grn_records enable row level security;

create policy "cosmetic_grn_service_all"
  on public.cosmetic_grn_records
  for all
  using (true)
  with check (true);
