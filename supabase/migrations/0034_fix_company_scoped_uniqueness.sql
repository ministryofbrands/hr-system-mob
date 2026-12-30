-- 0034: Fix company-scoped uniqueness on the lookup tables 0026 missed,
-- and make seed_company_defaults() work against the corrected indexes.
--
-- 0026_multi_tenant_companies.sql added company_id to eight lookup tables
-- (departments, branches, designations, employment_types, work_shifts,
-- holidays, leave_types, teams) but only replaced the GLOBAL
-- unique(lower(name)) index with a per-company one for two of them —
-- departments and branches. The other four with a name-uniqueness index
-- (work_shifts, leave_types, designations, employment_types) were left on
-- their old global index, which means two different tenants could never
-- both have, say, a "General Shift" work shift or an "Annual Leave" leave
-- type. teams has no name-uniqueness constraint at all, so it's unaffected.
--
-- This surfaced concretely as seed_company_defaults() (0033) failing with
-- "no unique or exclusion constraint matching the ON CONFLICT
-- specification" on work_shifts — its ON CONFLICT (company_id, lower(name))
-- target didn't exist yet. Fixed here, then re-applied.
--
-- Self-contained: also re-applies 0033's role_permissions.company_id/PK/RLS
-- change (idempotent — safe whether or not 0033 actually landed), since
-- the previous run's error rolled that back too. You can run this file
-- alone; no need to re-run 0033 separately first.

-- ─────────────────────────────────────────────────────────────────────────
-- 0. role_permissions.company_id + PK + RLS (from 0033, Part A) —
--    repeated here idempotently in case 0033's transaction rolled back.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.role_permissions add column if not exists company_id uuid references public.companies(id) on delete cascade;

update public.role_permissions
set company_id = (select id from public.companies order by created_at asc limit 1)
where company_id is null;

alter table public.role_permissions alter column company_id set not null;

alter table public.role_permissions drop constraint if exists role_permissions_pkey;
alter table public.role_permissions add primary key (company_id, role, permission);
create index if not exists role_permissions_company_id_idx on public.role_permissions(company_id);

alter table public.role_permissions enable row level security;

drop policy if exists role_permissions_select on public.role_permissions;
create policy role_permissions_select on public.role_permissions for select
  using (jwt_is_platform_admin() or company_id = jwt_company_id());

drop policy if exists role_permissions_write on public.role_permissions;
create policy role_permissions_write on public.role_permissions for all
  using (jwt_is_platform_admin() or (jwt_app_role() = 'super_admin' and company_id = jwt_company_id()))
  with check (jwt_is_platform_admin() or (jwt_app_role() = 'super_admin' and company_id = jwt_company_id()));

-- ─────────────────────────────────────────────────────────────────────────
-- 1. Company-scope the remaining name-uniqueness indexes.
-- ─────────────────────────────────────────────────────────────────────────
drop index if exists public.work_shifts_name_unique;
create unique index if not exists work_shifts_company_name_unique on public.work_shifts (company_id, lower(name));

drop index if exists public.leave_types_name_unique;
create unique index if not exists leave_types_company_name_unique on public.leave_types (company_id, lower(name));

drop index if exists public.designations_title_unique;
create unique index if not exists designations_company_title_unique on public.designations (company_id, lower(title));

drop index if exists public.employment_types_code_unique;
create unique index if not exists employment_types_company_code_unique on public.employment_types (company_id, lower(code));

-- ─────────────────────────────────────────────────────────────────────────
-- 2. Re-declare seed_company_defaults (identical to 0033's version) in
--    case that migration's transaction rolled back entirely when it hit
--    the work_shifts error. CREATE OR REPLACE is a no-op if 0033 is
--    already in place.
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.seed_company_defaults(p_company_id uuid, p_actor uuid default null)
returns void language plpgsql as $$
begin
  insert into public.departments (name, description, company_id, created_by) values
    ('Administration', 'Company leadership and administrative staff', p_company_id, p_actor),
    ('Human Resources', 'HR, recruitment, and people operations', p_company_id, p_actor),
    ('General', 'Default department for unassigned employees', p_company_id, p_actor)
  on conflict (company_id, lower(name)) do nothing;

  insert into public.work_shifts (name, start_time, end_time, grace_minutes, company_id, created_by) values
    ('General Shift', '09:00', '17:00', 15, p_company_id, p_actor)
  on conflict (company_id, lower(name)) do nothing;

  insert into public.holidays (name, date, recurring_annually, notes, company_id, created_by) values
    ('New Year''s Day', to_date(to_char(now(), 'YYYY') || '-01-01', 'YYYY-MM-DD'), true,
     'Starter placeholder — add your company''s real holiday calendar here.', p_company_id, p_actor)
  on conflict do nothing;

  insert into public.leave_types (name, default_annual_days, paid, requires_approval, company_id, created_by) values
    ('Annual Leave', 14, true, true, p_company_id, p_actor),
    ('Sick Leave', 7, true, true, p_company_id, p_actor),
    ('Casual Leave', 5, true, true, p_company_id, p_actor),
    ('Unpaid Leave', 0, false, true, p_company_id, p_actor)
  on conflict (company_id, lower(name)) do nothing;

  insert into public.role_permissions (company_id, role, permission)
  select p_company_id, role, permission from (values
    ('hr_admin', 'employees.view'), ('hr_admin', 'employees.edit'), ('hr_admin', 'employees.import'),
    ('hr_admin', 'leave.review'), ('hr_admin', 'offboarding.manage'), ('hr_admin', 'analytics.view'),
    ('hr_admin', 'recruitment.manage'),
    ('hr_director', 'employees.view'), ('hr_director', 'employees.edit'), ('hr_director', 'employees.import'),
    ('hr_director', 'leave.review'), ('hr_director', 'leave.escalate'), ('hr_director', 'offboarding.manage'),
    ('hr_director', 'offboarding.approve'), ('hr_director', 'analytics.view'), ('hr_director', 'payroll.finalize'),
    ('hr_director', 'recruitment.manage'),
    ('employee', 'profile.edit')
  ) as defaults(role, permission)
  on conflict (company_id, role, permission) do nothing;
end;
$$;

comment on function public.seed_company_defaults(uuid, uuid) is
  'Seeds a brand-new tenant with starter departments/work_shifts/holidays/leave_types/role_permissions. Called from POST /api/companies and scripts/create-company.ts right after the company row is inserted. Idempotent.';

-- ─────────────────────────────────────────────────────────────────────────
-- 3. Re-run the retroactive seed for every existing company. Also
--    re-covers the case where 0033's role_permissions company_id/RLS/PK
--    changes (Part A there) rolled back along with everything else in
--    the same transaction — if so, this migration needs 0033 re-run
--    first (its Part A is independent of the index bug and unaffected by
--    this file). This part only re-does the idempotent seeding.
-- ─────────────────────────────────────────────────────────────────────────
do $$
declare
  c record;
begin
  for c in select id from public.companies loop
    perform public.seed_company_defaults(c.id, null);
  end loop;
end $$;
