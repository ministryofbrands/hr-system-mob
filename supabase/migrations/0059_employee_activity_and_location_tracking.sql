-- Migration 0059: Enterprise Employee Activity & Real-Time Location Tracking Module Schema

-- 1. Add activity and tracking status columns to public.users
alter table public.users
  add column if not exists activity_status text default 'offline',
  add column if not exists last_active_at timestamptz,
  add column if not exists active_duration_seconds integer default 0,
  add column if not exists idle_duration_seconds integer default 0,
  add column if not exists location_accuracy double precision,
  add column if not exists tracking_status text default 'ended',
  add column if not exists work_arrangement text default 'office';

-- 2. Create employee_activity_logs table
create table if not exists public.employee_activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  date date not null,
  session_start_at timestamptz not null default now(),
  session_end_at timestamptz,
  last_active_at timestamptz not null default now(),
  status text not null default 'active', -- 'active' | 'idle' | 'offline' | 'ended'
  active_duration_seconds integer not null default 0,
  idle_duration_seconds integer not null default 0,
  mouse_signals_count integer not null default 0,
  keyboard_signals_count integer not null default 0,
  scroll_signals_count integer not null default 0,
  system_actions_count integer not null default 0,
  work_arrangement text not null default 'office', -- 'office' | 'wfh' | 'other'
  tracking_status text not null default 'active', -- 'active' | 'permission_denied' | 'stale' | 'ended'
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Indexing for performance
create index if not exists idx_employee_activity_logs_user_date on public.employee_activity_logs(user_id, date);
create index if not exists idx_employee_activity_logs_company_date on public.employee_activity_logs(company_id, date);

-- 3. Create location_access_audit_logs table
create table if not exists public.location_access_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id) on delete set null,
  target_user_id uuid references public.users(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  accessed_at timestamptz not null default now(),
  ip_address text,
  action text not null default 'view_employee_location'
);

create index if not exists idx_location_audit_company_date on public.location_access_audit_logs(company_id, accessed_at);
