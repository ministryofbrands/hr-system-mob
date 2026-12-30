-- 0026: Multi-tenant companies — lets a Platform Admin create and manage
-- multiple, fully isolated company HR systems (each its own users, leave,
-- payroll, etc.) from one NexaHR deployment.
--
-- IMPORTANT — read before running:
-- This migration covers the DATABASE layer only: the new `companies`
-- table, `company_id` on the tables RLS actually protects, and updated
-- RLS policies. It does NOT by itself make every API route tenant-safe:
-- ~66 of this app's API routes use `supabaseAdmin` (the service-role
-- client), which BYPASSES RLS entirely and relies on manual filtering in
-- application code. Those routes still need `.eq("company_id", ...)`
-- added by hand — see MULTI_TENANT_GUIDE.md in the project root for the
-- exact list and pattern. Do not treat this migration alone as "done."
--
-- Safe to run any number of times.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. companies — replaces the old company_profile singleton. One row per
--    tenant. company_profile is left in place untouched for backward
--    compatibility with any code still reading it, but is no longer the
--    source of truth going forward.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  legal_name text not null default '',
  registration_number text not null default '',
  industry text not null default '',
  website text not null default '',
  support_email text not null default '',
  phone text not null default '',
  address text not null default '',
  logo_url text not null default '',
  plan text not null default 'trial' check (plan in ('trial', 'active', 'suspended', 'cancelled')),
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists companies_name_unique on public.companies (lower(name));

-- Backfill: migrate the existing single company_profile row (if any) into
-- a real companies row, so existing installs don't lose their org's data.
insert into public.companies (id, name, legal_name, registration_number, industry, website, support_email, phone, address, logo_url, plan)
select gen_random_uuid(), coalesce(nullif(name, ''), 'My Company'), legal_name, registration_number, industry, website, support_email, phone, address, logo_url, 'active'
from public.company_profile
where id = true
  and not exists (select 1 from public.companies)
on conflict do nothing;

-- Fallback: if there was no company_profile row at all, still make sure at
-- least one default company exists to backfill existing users into.
insert into public.companies (name, plan)
select 'My Company', 'active'
where not exists (select 1 from public.companies);

-- ─────────────────────────────────────────────────────────────────────────
-- 2. users — tenant membership + the new Platform Admin tier.
--    is_platform_admin sits ABOVE company_id: a platform admin manages the
--    companies table itself and is not a member of any one company's org
--    chart, so company_id is nullable specifically for that role.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.users add column if not exists company_id uuid references public.companies(id) on delete restrict;
alter table public.users add column if not exists is_platform_admin boolean not null default false;

-- Backfill every existing user into the single pre-existing company.
update public.users set company_id = (select id from public.companies order by created_at asc limit 1)
where company_id is null;

-- Going forward company_id is required for every ordinary account (not
-- required for platform admins, hence the OR clause instead of `not null`).
alter table public.users drop constraint if exists users_company_id_required;
alter table public.users add constraint users_company_id_required
  check (is_platform_admin or company_id is not null);

create index if not exists users_company_id_idx on public.users(company_id);

-- ─────────────────────────────────────────────────────────────────────────
-- 3. company_id on the org-scoped lookup tables. These are the tables a
--    company admin manages directly (Company Settings hub) — each needs
--    its own per-tenant copy rather than being shared globally.
--    Transactional/per-employee tables (leave_requests, attendance,
--    payroll, etc.) are NOT given their own company_id column here —
--    they're scoped transitively through user_id -> users.company_id in
--    the RLS policies below, which is simpler and can't drift out of
--    sync with the employee's actual company.
-- ─────────────────────────────────────────────────────────────────────────
do $$
declare
  t text;
  default_company uuid;
begin
  select id into default_company from public.companies order by created_at asc limit 1;

  foreach t in array array['departments', 'branches', 'designations', 'employment_types', 'work_shifts', 'holidays', 'leave_types', 'teams']
  loop
    execute format('alter table public.%I add column if not exists company_id uuid references public.companies(id) on delete cascade', t);
    execute format('update public.%I set company_id = %L where company_id is null', t, default_company);
    execute format('alter table public.%I alter column company_id set not null', t);
    execute format('create index if not exists %I_company_id_idx on public.%I(company_id)', t, t);
  end loop;
end $$;

-- Drop the old global "name must be unique" indexes and replace with
-- per-company uniqueness — two different companies can both have an "IT"
-- department.
drop index if exists public.departments_name_unique;
create unique index if not exists departments_company_name_unique on public.departments (company_id, lower(name));
drop index if exists public.branches_name_unique;
create unique index if not exists branches_company_name_unique on public.branches (company_id, lower(name));

-- ─────────────────────────────────────────────────────────────────────────
-- 4. JWT helper — mirrors jwt_sub()/jwt_app_role() from 0001_init.sql.
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.jwt_company_id() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::json ->> 'company_id', '')::uuid
$$;

create or replace function public.jwt_is_platform_admin() returns boolean language sql stable as $$
  select coalesce((current_setting('request.jwt.claims', true)::json ->> 'is_platform_admin')::boolean, false)
$$;

-- Small helper used repeatedly below: is this row's owning user in the
-- caller's own company (or is the caller a platform admin)?
create or replace function public.same_company_as_user(target_user_id uuid) returns boolean language sql stable as $$
  select jwt_is_platform_admin() or exists (
    select 1 from public.users u where u.id = target_user_id and u.company_id = jwt_company_id()
  )
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- 5. RLS — companies table itself. Only platform admins manage companies;
--    a company's own users may read (not write) their own company's row,
--    since Company Settings pages display it.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.companies enable row level security;

drop policy if exists companies_select on public.companies;
create policy companies_select on public.companies for select
  using (jwt_is_platform_admin() or id = jwt_company_id());

drop policy if exists companies_write_platform_admin on public.companies;
create policy companies_write_platform_admin on public.companies for all
  using (jwt_is_platform_admin())
  with check (jwt_is_platform_admin());

-- ─────────────────────────────────────────────────────────────────────────
-- 6. RLS — users. Previously `users_select` was `using (true)` (any
--    signed-in user could read every user row, in every company). That is
--    now a cross-tenant leak and is replaced with company scoping.
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists users_select on public.users;
create policy users_select on public.users for select
  using (jwt_is_platform_admin() or company_id = jwt_company_id());

-- users_update_self / users_update_hr already scope by id/role from
-- 0021_lock_down_self_update_columns.sql's triggers; add company scoping
-- to the HR-wide update policy so HR in Company A can't touch Company B.
drop policy if exists users_update_hr on public.users;
create policy users_update_hr on public.users for update
  using (jwt_app_role() in ('hr', 'admin', 'hr_admin', 'hr_director', 'super_admin') and company_id = jwt_company_id());

-- Platform admins can insert new companies' first users (used by
-- scripts/create-company.ts) and manage the is_platform_admin flag itself.
drop policy if exists users_platform_admin_all on public.users;
create policy users_platform_admin_all on public.users for all
  using (jwt_is_platform_admin())
  with check (jwt_is_platform_admin());

-- ─────────────────────────────────────────────────────────────────────────
-- 7. RLS — the org-scoped lookup tables from step 3. Same select/write
--    pattern for all eight: read within your own company, write requires
--    HR-tier role AND same company (platform admins pass through).
-- ─────────────────────────────────────────────────────────────────────────
do $$
declare
  t text;
begin
  foreach t in array array['departments', 'branches', 'designations', 'employment_types', 'work_shifts', 'holidays', 'leave_types', 'teams']
  loop
    execute format('alter table public.%I enable row level security', t);

    execute format('drop policy if exists %I_select on public.%I', t, t);
    execute format(
      'create policy %I_select on public.%I for select using (jwt_is_platform_admin() or company_id = jwt_company_id())',
      t, t
    );

    execute format('drop policy if exists %I_write on public.%I', t, t);
    execute format(
      'create policy %I_write on public.%I for all using (jwt_is_platform_admin() or (jwt_app_role() in (%L,%L,%L,%L) and company_id = jwt_company_id())) with check (jwt_is_platform_admin() or (jwt_app_role() in (%L,%L,%L,%L) and company_id = jwt_company_id()))',
      t, t, 'admin', 'hr', 'hr_admin', 'hr_director', 'admin', 'hr', 'hr_admin', 'hr_director'
    );
  end loop;
end $$;

-- ─────────────────────────────────────────────────────────────────────────
-- 8. RLS — leave_requests, tightened to also require same-company (was
--    "user_id = jwt_sub() or jwt_app_role() in ('hr','admin')" with no
--    company check at all — an hr/admin in Company A could read/decide
--    Company B's leave requests).
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists leave_select on public.leave_requests;
create policy leave_select on public.leave_requests for select
  using (
    jwt_is_platform_admin()
    or user_id = jwt_sub()
    or (jwt_app_role() in ('hr', 'admin', 'hr_admin', 'hr_director', 'super_admin') and same_company_as_user(user_id))
  );

-- Note: this migration intentionally does not touch leave_insert/leave_update
-- (already scoped to user_id = jwt_sub() for the owner) beyond what's above —
-- see MULTI_TENANT_GUIDE.md for the remaining HR-facing decide/confirm
-- policies from 0022/0023, which need the same same_company_as_user() guard
-- added once you've confirmed this migration runs cleanly against your data.

comment on table public.companies is 'One row per tenant company. See MULTI_TENANT_GUIDE.md for the full multi-tenancy rollout plan.';
