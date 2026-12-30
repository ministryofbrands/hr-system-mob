-- FIX: same bug class as leave_requests, found in a second place —
-- 0019_education_qualification.sql.
--
-- Two separate problems, both making HR access silently fail:
--
-- 1. Wrong role values: policies check role in ('hr', 'admin') — the OLD
--    role names, same issue as leave_requests. No user is ever assigned
--    those roles anymore (see lib/auth.ts AppRole).
--
-- 2. Wrong claim reader entirely: 0019 uses Supabase's built-in
--    auth.jwt() / auth.uid(), but this app doesn't use Supabase Auth — it
--    signs its own JWTs and every other policy in the schema reads them
--    via the custom jwt_sub() / jwt_app_role() functions (see 0001_init).
--    auth.jwt()->>'role' returns Supabase's own unrelated 'role' claim,
--    never this app's app_role — so even fixing problem #1 alone
--    wouldn't have been enough.
--
-- Net effect: hr_view_education_salary, hr_update_education_salary, and
-- the HR half of employees_view_own_education_approval have never worked
-- for any real user, before or after 0007_role_hierarchy.sql.
--
-- Low real-world impact today: no app code currently queries
-- education_salary_mapping or education_qualification_approvals (that
-- feature was superseded by education_salary_adjustments, added later
-- in this project). But if either table gets wired up in future, this
-- would silently block HR — fixing it now while it's cheap.

drop policy if exists "hr_view_education_salary" on public.education_salary_mapping;
create policy "hr_view_education_salary" on public.education_salary_mapping
  for select using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists "hr_update_education_salary" on public.education_salary_mapping;
create policy "hr_update_education_salary" on public.education_salary_mapping
  for update using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists "employees_view_own_education_approval" on public.education_qualification_approvals;
create policy "employees_view_own_education_approval" on public.education_qualification_approvals
  for select using (user_id = jwt_sub() or jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

-- Safety check, unrelated to the RLS fix above: 0019 also tried to add a
-- CHECK constraint restricting users.education_qualification to a fixed
-- list ('High School', 'Bachelor', 'Master', ...). Because the column was
-- already created without a constraint back in 0017, Postgres silently
-- skips `ADD COLUMN IF NOT EXISTS ... CHECK (...)` in its entirety when
-- the column already exists — so in the normal 0017-then-0019 order this
-- constraint was never actually created. This just guarantees it, in
-- case your migrations ran in some other order: without this, saving a
-- qualification value like "Bachelor's Degree" (the format used by
-- education_salary_adjustments) would fail against the old fixed list.
alter table public.users drop constraint if exists users_education_qualification_check;
