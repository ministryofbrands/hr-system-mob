-- 0079_biometric_hardware_registration.sql
-- Hardware biometric fingerprint registration and live scan buffer

-- 1. Add biometric hardware fields to users table
alter table if exists public.users
  add column if not exists biometric_registered boolean default false,
  add column if not exists biometric_id text,
  add column if not exists biometric_registered_at timestamptz,
  add column if not exists biometric_device text;

create index if not exists idx_users_biometric_id on public.users(biometric_id);

-- 2. Create biometric_scans buffer table for real-time enrollment and punch auditing
create table if not exists public.biometric_scans (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  employee_code text not null,
  device_name text default 'Hikvision Wi-Fi Terminal',
  device_ip text,
  event_type text default 'enrollment_scan', -- 'enrollment_scan' | 'punch'
  status text default 'verified',           -- 'verified' | 'matched' | 'unregistered'
  raw_payload jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_biometric_scans_code on public.biometric_scans(employee_code, created_at desc);
create index if not exists idx_biometric_scans_created on public.biometric_scans(created_at desc);

alter table public.biometric_scans enable row level security;

create policy "Admins can view biometric scans"
  on public.biometric_scans for select
  using (true);

create policy "System can insert biometric scans"
  on public.biometric_scans for insert
  with check (true);
