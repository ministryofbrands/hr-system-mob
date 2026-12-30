-- Tier 3 (Admin) advanced features:
--   1. Soft-delete / archive employee records
--   2. Role/permission management beyond the 3 fixed roles
--   3. Advanced audit log (diff storage, indexes for filtering)
--   4. Payroll auto-sync tracking (so generated payslips can be told
--      apart from manually entered ones, and re-synced safely)

-- ─────────────────────────────────────────────────────────────────────────
-- 1. Soft-delete / archive
-- ─────────────────────────────────────────────────────────────────────────
-- Employees are never hard-deleted (payroll/leave/attendance history must
-- survive) — instead they're archived. Archived accounts can't log in
-- (enforced in lib/auth.ts alongside account_status) and are excluded from
-- the default employee list / org chart / analytics.
alter table public.users
  add column if not exists deleted_at timestamptz,
  add column if not exists archived_by uuid references public.users(id) on delete set null,
  add column if not exists archive_reason text;

create index if not exists users_deleted_at_idx on public.users(deleted_at);

-- ─────────────────────────────────────────────────────────────────────────
-- 2. Custom permissions (beyond admin/hr/employee)
-- ─────────────────────────────────────────────────────────────────────────
-- Each of the 3 roles still has a sensible default permission set (defined
-- in lib/permissions.ts), configurable per-deployment via role_permissions.
-- Individual users can additionally be granted/revoked specific permissions
-- without changing their role, via users.permission_overrides.
create table if not exists public.role_permissions (
  role text not null check (role in ('admin', 'hr', 'employee')),
  permission text not null,
  primary key (role, permission)
);

-- Seed sensible defaults. Admin gets everything at query time (see
-- lib/permissions.ts DEFAULT_ROLE_PERMISSIONS) — this table only needs to
-- carry HR/employee grants plus anything an admin customizes later.
--
-- Wrapped in a DO block: if 0007_role_hierarchy.sql has already run (or this
-- migration is re-run out of order), role_permissions_role_check will have
-- already been narrowed to ('hr_director','hr_admin','employee') and the
-- legacy 'hr' rows below would violate it — but those rows have already
-- been migrated to 'hr_admin' by 0007, so there's nothing left to seed and
-- we simply skip instead of failing the whole script.
do $$
begin
  insert into public.role_permissions (role, permission) values
    ('hr', 'employees.view'), ('hr', 'employees.edit'), ('hr', 'employees.import'),
    ('hr', 'leave.review'), ('hr', 'offboarding.manage'), ('hr', 'analytics.view'),
    ('employee', 'profile.edit')
  on conflict do nothing;
exception
  when check_violation then
    null;
end $$;

-- { "add": ["permission.a"], "remove": ["permission.b"] } — additive/
-- subtractive overrides layered on top of the user's role defaults.
-- Effective permissions are computed in lib/permissions.ts.
alter table public.users
  add column if not exists permission_overrides jsonb not null default '{"add": [], "remove": []}'::jsonb;

-- ─────────────────────────────────────────────────────────────────────────
-- 3. Advanced audit log
-- ─────────────────────────────────────────────────────────────────────────
-- `meta` already exists; we standardize on storing { before, after } there
-- for update-type actions so the UI can render a diff view. `diff` is a
-- generated convenience column so filtering/export can cheaply detect
-- "had a diff" without inspecting meta shape in application code.
alter table public.audit_log
  add column if not exists diff jsonb;

create index if not exists audit_log_created_at_idx on public.audit_log(created_at desc);
create index if not exists audit_log_action_idx on public.audit_log(action);
create index if not exists audit_log_actor_id_idx on public.audit_log(actor_id);

-- ─────────────────────────────────────────────────────────────────────────
-- 4. Payroll auto-sync
-- ─────────────────────────────────────────────────────────────────────────
-- Payslips generated automatically from an employee's current base_salary
-- (rather than entered by hand) are tagged so re-running the sync can
-- safely update them without clobbering manual entries, and so the UI can
-- label them.
alter table public.payslips
  add column if not exists source text not null default 'manual' check (source in ('manual', 'auto_sync')),
  add column if not exists synced_at timestamptz;

-- One payslip per employee per month/year/source — re-running the sync
-- updates the existing auto_sync row instead of creating duplicates, while
-- still allowing a separate manually-entered payslip to coexist if HR keys
-- one in directly.
create unique index if not exists payslips_user_month_year_source_idx
  on public.payslips(user_id, month, year, source);

-- Richer employee fields: start date, employment type, base salary.
alter table public.users
  add column if not exists start_date date,
  add column if not exists employment_type text not null default 'full_time'
    check (employment_type in ('full_time', 'part_time', 'contract', 'intern')),
  add column if not exists base_salary numeric;

create index if not exists users_manager_id_idx on public.users(manager_id);
