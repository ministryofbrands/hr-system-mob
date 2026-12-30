-- Migration 0060: Professional Work-From-Home (WFH) Mouse & Activity Monitoring Module Schema

-- 1. Create wfh_activity_events table for chronological timeline events
create table if not exists public.wfh_activity_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  date date not null,
  timestamp timestamptz not null default now(),
  event_type text not null, -- 'wfh_session_start' | 'active' | 'idle' | 'activity_resumed' | 'wfh_session_ended'
  mouse_moves integer not null default 0,
  mouse_clicks integer not null default 0,
  key_strokes integer not null default 0,
  scrolls integer not null default 0,
  details text,
  created_at timestamptz not null default now()
);

create index if not exists idx_wfh_events_user_date on public.wfh_activity_events(user_id, date, timestamp);

-- 2. Create wfh_activity_summaries table for WFH session aggregation
create table if not exists public.wfh_activity_summaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  date date not null,
  wfh_session_start timestamptz not null default now(),
  wfh_session_end timestamptz,
  last_mouse_activity_at timestamptz,
  last_interaction_at timestamptz not null default now(),
  total_active_seconds integer not null default 0,
  total_idle_seconds integer not null default 0,
  total_mouse_clicks integer not null default 0,
  total_mouse_moves integer not null default 0,
  total_keystrokes integer not null default 0,
  total_scrolls integer not null default 0,
  status text not null default 'Active', -- 'Active' | 'Idle' | 'Offline'
  scheduled_hours_str text default '08:30 - 17:00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);

create index if not exists idx_wfh_summaries_company_date on public.wfh_activity_summaries(company_id, date);

-- 3. Create wfh_audit_logs table for logging HR/Admin inspection of WFH activity data
create table if not exists public.wfh_audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id) on delete set null,
  target_user_id uuid references public.users(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  accessed_at timestamptz not null default now(),
  action text not null default 'view_wfh_monitoring_dashboard'
);

create index if not exists idx_wfh_audit_company_date on public.wfh_audit_logs(company_id, accessed_at);
