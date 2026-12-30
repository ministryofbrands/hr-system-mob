-- Migration 0077: Multi-Branch management per company
create table if not exists public.company_branches (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  code text,
  address text,
  city text,
  phone text,
  is_headquarters boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, name)
);

create index if not exists idx_company_branches_company on public.company_branches(company_id);

alter table public.company_branches enable row level security;

create policy "company_branches_service_all"
  on public.company_branches
  for all
  using (true)
  with check (true);
