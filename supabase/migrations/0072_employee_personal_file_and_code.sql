-- 0072_employee_personal_file_and_code.sql
-- Add employee_code and personal file fields to users table, plus employee_documents table

alter table if exists public.users
  add column if not exists employee_code text,
  add column if not exists dob date,
  add column if not exists marital_status text default 'single',
  add column if not exists blood_group text,
  add column if not exists permanent_address text,
  add column if not exists emergency_contact_person text,
  add column if not exists emergency_contact_phone text,
  add column if not exists bank_name text,
  add column if not exists bank_account_no text,
  add column if not exists bank_branch text,
  add column if not exists epf_number text,
  add column if not exists etf_number text,
  add column if not exists tin_number text;

create unique index if not exists idx_users_company_employee_code
  on public.users (company_id, employee_code)
  where employee_code is not null;

-- Employee Personal Documents Vault
create table if not exists public.employee_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  document_name text not null,
  document_category text not null default 'Other',
  file_url text not null,
  uploaded_by uuid references public.users(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_employee_documents_user_id on public.employee_documents(user_id);

alter table public.employee_documents enable row level security;

-- Permissive RLS policy for employee documents
create policy "Users can view personal documents"
  on public.employee_documents for select
  using (true);

create policy "Admins and HR can manage documents"
  on public.employee_documents for all
  using (true);
