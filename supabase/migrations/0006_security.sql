-- Security hardening:
--   1. Account lockout after repeated failed logins
--   2. Email verification for self-registered accounts
--   3. Password reset ("forgot password") tokens
--   4. 2FA backup/recovery codes
--   5. Rate limiting store for /api/auth/login and /api/auth/register

-- ─────────────────────────────────────────────────────────────────────────
-- 1. Account lockout
-- ─────────────────────────────────────────────────────────────────────────
-- Tracked per-account (not per-IP — that's the separate rate limiter below,
-- which stops brute-forcing many accounts from one IP). This stops
-- brute-forcing ONE account from many IPs.
alter table public.users
  add column if not exists failed_login_attempts integer not null default 0,
  add column if not exists locked_until timestamptz;

-- ─────────────────────────────────────────────────────────────────────────
-- 2. Email verification
-- ─────────────────────────────────────────────────────────────────────────
-- Seeded/admin-created accounts are considered pre-verified (default true);
-- self-registration explicitly sets this false when it inserts the row.
alter table public.users
  add column if not exists email_verified boolean not null default true,
  add column if not exists email_verify_token_hash text,
  add column if not exists email_verify_expires timestamptz;

-- ─────────────────────────────────────────────────────────────────────────
-- 3. Password reset
-- ─────────────────────────────────────────────────────────────────────────
-- We store a SHA-256 hash of the reset token, never the token itself —
-- same reasoning as password hashing: a DB read alone shouldn't be enough
-- to mint a working reset link.
alter table public.users
  add column if not exists password_reset_token_hash text,
  add column if not exists password_reset_expires timestamptz;

-- ─────────────────────────────────────────────────────────────────────────
-- 4. 2FA recovery codes
-- ─────────────────────────────────────────────────────────────────────────
-- One row per code, hashed, single-use (deleted on redemption). Generated
-- as a batch of 10 when 2FA is enabled; regenerating replaces the set.
create table if not exists public.mfa_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists mfa_recovery_codes_user_id_idx on public.mfa_recovery_codes(user_id);

alter table public.mfa_recovery_codes enable row level security;

-- Only the service role (supabaseAdmin) ever touches this table — codes
-- are validated server-side during the MFA step, before a session exists.
drop policy if exists mfa_recovery_codes_no_client_access on public.mfa_recovery_codes;
create policy mfa_recovery_codes_no_client_access on public.mfa_recovery_codes
  for all using (false) with check (false);

-- ─────────────────────────────────────────────────────────────────────────
-- 5. Rate limiting store
-- ─────────────────────────────────────────────────────────────────────────
-- Generic sliding-window counter keyed by (scope, key) — e.g.
-- scope='login', key='<ip>' or scope='register', key='<ip>'. Backed by
-- Postgres rather than in-process memory so it works correctly across
-- multiple server instances/serverless invocations (the same reason
-- real-time notifications need to move off in-process pub/sub).
create table if not exists public.rate_limit_hits (
  id bigint generated always as identity primary key,
  scope text not null,
  key text not null,
  created_at timestamptz not null default now()
);

create index if not exists rate_limit_hits_scope_key_created_idx
  on public.rate_limit_hits(scope, key, created_at desc);

alter table public.rate_limit_hits enable row level security;

drop policy if exists rate_limit_hits_no_client_access on public.rate_limit_hits;
create policy rate_limit_hits_no_client_access on public.rate_limit_hits
  for all using (false) with check (false);

-- Cheap periodic cleanup so this table doesn't grow forever. Call from a
-- cron job (see the payroll cron work) or just run it manually now and
-- then — rows older than a day are useless for rate limiting anyway.
create or replace function public.prune_rate_limit_hits() returns void as $$
  delete from public.rate_limit_hits where created_at < now() - interval '1 day';
$$ language sql;
