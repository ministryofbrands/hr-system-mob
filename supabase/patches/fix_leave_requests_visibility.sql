-- FIX: employee leave requests not visible to HR Admin / HR Director.
--
-- Root cause: 0001_init.sql originally created `leave_select` scoped to
-- role in ('hr', 'admin') — the OLD role names. 0007_role_hierarchy.sql
-- renamed roles to ('hr_admin', 'hr_director', 'super_admin') and
-- re-created this policy with the new names, but if 0007 never actually
-- applied cleanly against your live database (the project has hit several
-- migrations that failed partway through), the database is still enforcing
-- the OLD policy. Since no user in the app is ever assigned the literal
-- role 'hr' or 'admin' anymore (see lib/auth.ts AppRole), that old policy
-- silently matches nobody — so HR Admin/Director can submit the request
-- (insert always succeeds) but can never SELECT anyone else's row back,
-- making it look like the request "never arrives."
--
-- This patch re-asserts the correct policy directly. Safe to run any
-- number of times.

drop policy if exists leave_select on public.leave_requests;
create policy leave_select on public.leave_requests for select
  using (user_id = jwt_sub() or jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists leave_update on public.leave_requests;
create policy leave_update on public.leave_requests for update
  using (
    user_id = jwt_sub()
    or jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin')
  );

-- Quick sanity check after running: this should return actual role values
-- like 'hr_admin' / 'hr_director' / 'super_admin' / 'employee' — if you
-- see 'hr' or 'admin' anywhere in here, those rows also need migrating
-- (0007_role_hierarchy.sql handles that, or run it manually):
-- select distinct role from public.users;
