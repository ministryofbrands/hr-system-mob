-- 0033: Tenant provisioning defaults + closes a real cross-tenant leak in
-- role_permissions.
--
-- Part A — role_permissions was NEVER company-scoped (created in
-- 0005_admin_advanced.sql, before multi-tenancy existed, and 0026/0027
-- both missed it since it wasn't in either table-sweep list). Today,
-- ANY company's Super Admin editing "what can an hr_admin do" via
-- PUT /api/permissions changes that role's defaults for every tenant in
-- the deployment. That's not just a provisioning gap, it's a live
-- cross-tenant write. Fixed here by giving it a real company_id.
--
-- Part B — seed_company_defaults(): the function POST /api/companies (and
-- scripts/create-company.ts) call right after creating a tenant, so new
-- companies stop landing with empty departments/leave_types/holidays/
-- work_shifts/role_permissions dropdowns. Idempotent — safe to call more
-- than once for the same company.
--
-- Safe to run any number of times.

-- ─────────────────────────────────────────────────────────────────────────
-- A1. company_id on role_permissions. Backfill: every existing row was
--     written back when this table was implicitly single-tenant, so it
--     backfills to the original/default company only, exactly like 0026/
--     0027 do for the other pre-multi-tenancy tables. Every OTHER
--     existing company gets nothing here (that's the bug) — they instead
--     get seeded properly by seed_company_defaults() below, run
--     retroactively for them in Part C.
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
-- B. seed_company_defaults(p_company_id, p_actor) — one-shot starter data
--    for a brand-new tenant. ON CONFLICT DO NOTHING throughout so it's
--    safe to re-run (e.g. if provisioning partially failed and is retried).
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

  -- Deliberately a single, clearly-generic placeholder rather than a
  -- guessed regional calendar — a wrong national-holiday list is worse
  -- than an empty one. The company's own HR/admin fills in the rest from
  -- Company Settings, same place they'd edit this one.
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

  -- role_permissions: mirror the deployment-wide defaults 0005/0007/0011
  -- originally seeded, so a new tenant's hr_director/hr_admin/employee
  -- start with the same sane baseline every other tenant got by accident
  -- of history, not with a totally empty role editor.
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
-- C. Retroactive fix: every EXISTING company (besides the original
--    default one, which already has real data) gets seeded now too, so
--    this migration also closes the gap for tenants created before today
--    — not just future ones.
-- ─────────────────────────────────────────────────────────────────────────
do $$
declare
  c record;
begin
  for c in select id from public.companies loop
    perform public.seed_company_defaults(c.id, null);
  end loop;
end $$;
