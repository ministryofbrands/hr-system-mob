-- 0032: Platform Super Admin hardening — closes two real gaps found while
-- implementing the Platform Super Admin requirements doc:
--
-- 1. companies.plan could already be set to 'suspended'/'cancelled' from the
--    /companies/[id] console, but NOTHING actually enforced it — a
--    suspended tenant's users could still log in and use the app normally.
--    This migration adds suspended_at/suspended_reason so the enforcement
--    added in lib/auth.ts and the login route has something to check and
--    display ("suspended since ... — reason: ...").
--
-- 2. audit_log had no way to distinguish a platform-level action (creating/
--    suspending a tenant, cross-tenant user lock) from an ordinary
--    tenant-scoped action (an HR Director approving leave). Adding `scope`
--    lets the audit log UI filter to "platform" actions specifically, per
--    requirement 8 in the Platform Super Admin spec.
--
-- Safe to run any number of times.

alter table public.companies
  add column if not exists suspended_at timestamptz,
  add column if not exists suspended_reason text;

-- Backfill: any company already sitting at plan='suspended' from before
-- this column existed gets a suspended_at stamp now, so enforcement doesn't
-- treat "already suspended" as "never suspended".
update public.companies
  set suspended_at = now()
  where plan = 'suspended' and suspended_at is null;

alter table public.audit_log
  add column if not exists scope text not null default 'tenant' check (scope in ('platform', 'tenant'));

create index if not exists audit_log_scope_idx on public.audit_log(scope);

-- Backfill: existing rows whose action already clearly reads as
-- platform-level (created before `scope` existed) get reclassified rather
-- than left mis-tagged as 'tenant'.
update public.audit_log
  set scope = 'platform'
  where scope = 'tenant'
    and (action like 'companies.%' or action like 'platform.%');
