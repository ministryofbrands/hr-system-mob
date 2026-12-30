-- 0025: Developer Console — the Super-Admin-only "Developer Features" hub:
-- Feature Flags, Application Settings, Maintenance Mode, API Key
-- Management, System Logs, Error Logs, Version Management, and a
-- Database Backup & Restore tool.
--
-- Scope note on backup/restore: this backs up and restores CONFIGURATION
-- data only (company profile, org lookup lists, feature flags, app
-- settings, role permission defaults) — never users/employees/payroll/
-- attendance/leave records. A one-click "restore" that could silently
-- overwrite live employee or payroll data from an old snapshot is a much
-- riskier feature than the checklist implies, so it's deliberately scoped
-- to config/reference data, which is exactly what "developer" tooling
-- (env-like settings) should cover. Everything here is real, wired to
-- Supabase, and gated to super_admin both by RLS and by API route checks.

-- ─────────────────────────────────────────────────────────────────────────
-- feature_flags
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.feature_flags (
  id uuid primary key default gen_random_uuid(),
  key text not null,
  name text not null,
  description text not null default '',
  enabled boolean not null default false,
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create unique index if not exists feature_flags_key_unique on public.feature_flags (lower(key));

-- ─────────────────────────────────────────────────────────────────────────
-- app_settings — small key/value store for developer-managed application
-- settings. Two well-known keys are used by the app itself: "general"
-- (misc application settings) and "maintenance" (maintenance-mode state,
-- read by every signed-in page load).
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values
  ('general', '{"appName":"NexaHR","supportEmail":"","sessionTimeoutMinutes":60,"allowSelfRegistration":true}'::jsonb),
  ('maintenance', '{"enabled":false,"message":"NexaHR is undergoing scheduled maintenance. Please check back shortly.","allowedRoles":["super_admin"]}'::jsonb)
on conflict (key) do nothing;

-- ─────────────────────────────────────────────────────────────────────────
-- api_keys — only the salted hash + a display prefix are ever stored; the
-- raw key is returned exactly once, at creation time.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.api_keys (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  key_prefix text not null,
  key_hash text not null,
  scopes text[] not null default '{}',
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

-- ─────────────────────────────────────────────────────────────────────────
-- system_logs — shared table for both "System Logs" and "Error Logs" in
-- the UI (filtered client-side / via query param by `level`).
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.system_logs (
  id uuid primary key default gen_random_uuid(),
  level text not null check (level in ('info', 'warn', 'error')),
  source text not null,
  message text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists system_logs_created_at_idx on public.system_logs (created_at desc);
create index if not exists system_logs_level_idx on public.system_logs (level);

-- ─────────────────────────────────────────────────────────────────────────
-- app_versions — release/changelog history for the Version Management tab.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.app_versions (
  id uuid primary key default gen_random_uuid(),
  version text not null,
  notes text not null default '',
  released_at timestamptz not null default now(),
  created_by uuid references public.users(id) on delete set null
);

-- ─────────────────────────────────────────────────────────────────────────
-- db_backups — metadata for config snapshots stored in the
-- "developer-backups" storage bucket (created below).
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.db_backups (
  id uuid primary key default gen_random_uuid(),
  filename text not null,
  size_bytes bigint not null default 0,
  storage_path text not null,
  tables text[] not null default '{}',
  status text not null default 'completed',
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

insert into storage.buckets (id, name, public)
values ('developer-backups', 'developer-backups', false)
on conflict (id) do nothing;

-- ─────────────────────────────────────────────────────────────────────────
-- RLS — super_admin only, every table. All app access goes through
-- supabaseAdmin (service role, bypasses RLS) after an explicit
-- requireRole(session, ["super_admin"]) check in the route handler, so
-- this is defense-in-depth, matching the rest of the codebase's pattern.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.feature_flags enable row level security;
alter table public.app_settings enable row level security;
alter table public.api_keys enable row level security;
alter table public.system_logs enable row level security;
alter table public.app_versions enable row level security;
alter table public.db_backups enable row level security;

drop policy if exists feature_flags_super_admin on public.feature_flags;
create policy feature_flags_super_admin on public.feature_flags for all
  using (jwt_app_role() = 'super_admin') with check (jwt_app_role() = 'super_admin');

-- app_settings.maintenance must be readable by every signed-in role (the
-- app shell checks it on every page load to decide whether to block
-- non-super-admins), everything else stays super_admin-only.
drop policy if exists app_settings_select_maintenance on public.app_settings;
create policy app_settings_select_maintenance on public.app_settings for select
  using (key = 'maintenance' or jwt_app_role() = 'super_admin');
drop policy if exists app_settings_write on public.app_settings;
create policy app_settings_write on public.app_settings for all
  using (jwt_app_role() = 'super_admin') with check (jwt_app_role() = 'super_admin');

drop policy if exists api_keys_super_admin on public.api_keys;
create policy api_keys_super_admin on public.api_keys for all
  using (jwt_app_role() = 'super_admin') with check (jwt_app_role() = 'super_admin');

drop policy if exists system_logs_super_admin on public.system_logs;
create policy system_logs_super_admin on public.system_logs for all
  using (jwt_app_role() = 'super_admin') with check (jwt_app_role() = 'super_admin');

drop policy if exists app_versions_super_admin on public.app_versions;
create policy app_versions_super_admin on public.app_versions for all
  using (jwt_app_role() = 'super_admin') with check (jwt_app_role() = 'super_admin');

drop policy if exists db_backups_super_admin on public.db_backups;
create policy db_backups_super_admin on public.db_backups for all
  using (jwt_app_role() = 'super_admin') with check (jwt_app_role() = 'super_admin');
