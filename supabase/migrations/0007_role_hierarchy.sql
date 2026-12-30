-- Role hierarchy restructuring:
--   admin -> super_admin
--   hr    -> hr_admin
--   (new) hr_director  — sits between super_admin and hr_admin
--   employee stays employee
--
-- Safe to run on top of 0001-0006. Existing 'admin'/'hr' rows are migrated
-- in place; no manual data fixup required.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. users.role / users.requested_role
-- ─────────────────────────────────────────────────────────────────────────
alter table public.users drop constraint if exists users_role_check;
alter table public.users drop constraint if exists users_requested_role_check;

-- Widen the constraint first so the UPDATE below can write new values
-- alongside old ones, then migrate the data, then narrow the constraint.
alter table public.users add constraint users_role_check
  check (role in ('admin', 'hr', 'employee', 'super_admin', 'hr_director', 'hr_admin'));
alter table public.users add constraint users_requested_role_check
  check (requested_role in ('admin', 'hr', 'employee', 'super_admin', 'hr_director', 'hr_admin'));

update public.users set role = 'super_admin' where role = 'admin';
update public.users set role = 'hr_admin' where role = 'hr';
update public.users set requested_role = 'super_admin' where requested_role = 'admin';
update public.users set requested_role = 'hr_admin' where requested_role = 'hr';

alter table public.users drop constraint users_role_check;
alter table public.users add constraint users_role_check
  check (role in ('super_admin', 'hr_director', 'hr_admin', 'employee'));
alter table public.users drop constraint users_requested_role_check;
alter table public.users add constraint users_requested_role_check
  check (requested_role in ('super_admin', 'hr_director', 'hr_admin', 'employee'));

alter table public.users alter column role set default 'employee';

-- ─────────────────────────────────────────────────────────────────────────
-- 2. role_permissions.role (from 0005_admin_advanced.sql)
-- ─────────────────────────────────────────────────────────────────────────
alter table public.role_permissions drop constraint if exists role_permissions_role_check;
alter table public.role_permissions add constraint role_permissions_role_check
  check (role in ('admin', 'hr', 'employee', 'super_admin', 'hr_director', 'hr_admin'));

update public.role_permissions set role = 'hr_admin' where role = 'hr';
delete from public.role_permissions where role = 'admin'; -- super_admin stays implicit-all, never stored

alter table public.role_permissions drop constraint role_permissions_role_check;
alter table public.role_permissions add constraint role_permissions_role_check
  check (role in ('hr_director', 'hr_admin', 'employee'));

-- ─────────────────────────────────────────────────────────────────────────
-- 3. Approval-chain columns for the workflows the spec calls out that
--    already have a home table. (Promotions / salary increases / offer
--    letters / recruitment need new tables — not added here, see README.)
-- ─────────────────────────────────────────────────────────────────────────

-- Offboarding: HR Admin initiates, HR Director (or Super Admin) must
-- approve before it can be marked completed (this is how "Termination"
-- approval from the spec is enforced for the module that exists today).
alter table public.offboarding add column if not exists approval_status text
  not null default 'pending_director_approval'
  check (approval_status in ('pending_director_approval', 'approved', 'rejected'));
alter table public.offboarding add column if not exists approved_by uuid references public.users(id) on delete set null;
alter table public.offboarding add column if not exists approved_at timestamptz;

-- Payslips: HR Admin processes (draft), HR Director (or Super Admin)
-- finalizes. This is a NEW column — payslips already has a `status` column
-- ('Paid'/'Processing') for payment state, so the approval-chain state
-- lives separately in `approval_status` to avoid colliding with it.
-- Existing rows are treated as already-finalized so current data doesn't
-- silently disappear from employee-visible payroll.
alter table public.payslips add column if not exists approval_status text
  not null default 'finalized'
  check (approval_status in ('draft', 'pending_director_approval', 'finalized'));
alter table public.payslips add column if not exists approved_by uuid references public.users(id) on delete set null;
alter table public.payslips add column if not exists approved_at timestamptz;

-- Leave: long requests (>5 days) escalate to HR Director instead of being
-- closeable by HR Admin alone ("High-Level Leave Escalations").
alter table public.leave_requests add column if not exists escalated boolean not null default false;
update public.leave_requests set escalated = true where days > 5 and status = 'Pending';

-- ─────────────────────────────────────────────────────────────────────────
-- 4. Re-point every RLS policy at the new role names + hierarchy
-- ─────────────────────────────────────────────────────────────────────────

drop policy if exists users_update_hr on public.users;
create policy users_update_hr on public.users for update
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists leave_select on public.leave_requests;
create policy leave_select on public.leave_requests for select
  using (user_id = jwt_sub() or jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists leave_update on public.leave_requests;
create policy leave_update on public.leave_requests for update
  using (
    user_id = jwt_sub()
    or jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin')
  );

drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance for select
  using (user_id = jwt_sub() or jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists payslips_select on public.payslips;
create policy payslips_select on public.payslips for select
  using (
    (user_id = jwt_sub() and approval_status = 'finalized')
    or jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin')
  );

drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents for select
  using (user_id = jwt_sub() or jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

-- Offboarding: HR Admin can create/edit day-to-day fields; approval fields
-- are additionally gated at the API layer (lib/permissions.ts) since RLS
-- can't easily diff "which columns changed" — this policy keeps the row
-- visible/writable to the whole HR chain and Super Admin.
drop policy if exists offboarding_hr on public.offboarding;
create policy offboarding_hr on public.offboarding for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

-- Audit log: Super Admin only (technical/security surface).
drop policy if exists audit_admin on public.audit_log;
create policy audit_admin on public.audit_log for select
  using (jwt_app_role() = 'super_admin');

-- storage.objects policies from 0002_storage.sql
drop policy if exists documents_read on storage.objects;
create policy documents_read on storage.objects for select
  using (
    bucket_id = 'documents'
    and (
      (storage.foldername(name))[1] = jwt_sub()::text
      or public.jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin')
    )
  );

drop policy if exists documents_write on storage.objects;
create policy documents_write on storage.objects for insert
  with check (bucket_id = 'documents' and public.jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

-- ─────────────────────────────────────────────────────────────────────────
-- 5. HR Director gets a starter set of role_permissions defaults (review /
--    analytics-heavy, not operational). Tune from the Settings > Roles UI.
-- ─────────────────────────────────────────────────────────────────────────
insert into public.role_permissions (role, permission)
values
  ('hr_director', 'employees.view'),
  ('hr_director', 'analytics.view'),
  ('hr_director', 'payroll.manage'),
  ('hr_director', 'leave.review'),
  ('hr_director', 'offboarding.manage')
on conflict do nothing;
