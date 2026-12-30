-- 0028: 0026/0027 added company-scoped RLS policies, but as ADDITIONAL
-- permissive policies alongside the original ones — and Postgres OR's all
-- permissive policies for the same command together. That means the
-- original, company-blind HR-wide policies (documents_select,
-- attendance_select/insert/update, leave_update) were still silently
-- granting cross-company access the whole time; adding a scoped policy
-- next to an unscoped one never narrows anything. This migration DROPS
-- and REPLACES those specific policies instead of adding beside them.
--
-- Also verified while reviewing this: attendance_overview()/
-- recent_attendance_today() had the identical problem (no company filter
-- at all, aggregating across every company) — that's fixed separately in
-- 0027_close_remaining_tenant_gaps.sql (section 7), not duplicated here.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. documents — was `user_id = jwt_sub() or role in (hr...)` (any HR role
--    could read any company's documents).
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents for select
  using (
    user_id = jwt_sub()
    or jwt_is_platform_admin()
    or (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') and company_id = jwt_company_id())
  );

-- ─────────────────────────────────────────────────────────────────────────
-- 2. attendance — same pattern, same fix.
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance for select
  using (
    user_id = jwt_sub()
    or jwt_is_platform_admin()
    or (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') and same_company_as_user(user_id))
  );

-- ─────────────────────────────────────────────────────────────────────────
-- 3. leave_requests — leave_update (confirm/approve/reject) had the same
--    gap; flagged as a known follow-up in 0026's own comment.
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists leave_update on public.leave_requests;
create policy leave_update on public.leave_requests for update
  using (
    user_id = jwt_sub()
    or jwt_is_platform_admin()
    or (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') and same_company_as_user(user_id))
  );

-- ─────────────────────────────────────────────────────────────────────────
-- 4. offboarding — offboarding_hr referenced stale pre-0007 role names
--    ('hr','admin' instead of 'hr_admin'/'hr_director'/'super_admin'), so
--    it was already a dead policy rather than a live leak, but fix it
--    properly while here rather than leave a landmine for later.
-- ─────────────────────────────────────────────────────────────────────────
drop policy if exists offboarding_hr on public.offboarding;
create policy offboarding_hr on public.offboarding for all
  using (
    jwt_is_platform_admin()
    or (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') and same_company_as_user(user_id))
  )
  with check (
    jwt_is_platform_admin()
    or (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') and same_company_as_user(user_id))
  );

-- Note: attendance_overview()/recent_attendance_today() are NOT touched
-- here — 0027_close_remaining_tenant_gaps.sql (section 7) already redefined
-- both with a required p_company_id argument. Redefining them again here
-- with a different parameter order would create a second, conflicting
-- overload rather than replacing the first (Postgres distinguishes
-- overloads by parameter order/types), which breaks PostgREST's ability to
-- resolve the named-argument RPC call unambiguously. Leave that fix to 0027.

-- ─────────────────────────────────────────────────────────────────────────
-- 5. upcoming_birthdays() (0010_birthdays.sql) — powers app/api/analytics,
--    also completely unscoped (every company's birthdays, mixed together).
-- ─────────────────────────────────────────────────────────────────────────
drop function if exists public.upcoming_birthdays(int);
create or replace function public.upcoming_birthdays(days_ahead int default 30, p_company_id uuid default null)
returns table(id uuid, name text, department text, avatar_color text, date_of_birth date, days_until int)
language plpgsql stable as $$
declare
  r record;
  this_year_bday date;
  cur_year int := extract(year from current_date)::int;
begin
  for r in
    select u.id, u.name, u.department, u.avatar_color, u.date_of_birth
    from public.users u
    where u.date_of_birth is not null and u.account_status = 'active'
      and (p_company_id is null or u.company_id = p_company_id)
  loop
    begin
      this_year_bday := make_date(cur_year, extract(month from r.date_of_birth)::int, extract(day from r.date_of_birth)::int);
    exception when others then
      this_year_bday := make_date(cur_year, 2, 28);
    end;

    if this_year_bday < current_date then
      this_year_bday := this_year_bday + interval '1 year';
    end if;

    if (this_year_bday - current_date) <= days_ahead then
      id := r.id;
      name := r.name;
      department := r.department;
      avatar_color := r.avatar_color;
      date_of_birth := r.date_of_birth;
      days_until := (this_year_bday - current_date)::int;
      return next;
    end if;
  end loop;

  return;
end;
$$;
grant execute on function public.upcoming_birthdays(int, uuid) to authenticated, anon;
comment on function public.upcoming_birthdays(int, uuid) is
  'p_company_id defaults to null (unscoped) only so it is not a breaking signature change; app/api/analytics MUST always pass the caller''s own company_id explicitly — see 0028.';

-- ─────────────────────────────────────────────────────────────────────────
-- 6. app/api/company-settings/profile was still reading/writing the OLD
--    company_profile singleton table post-migration (never updated to
--    target `companies`), so "Company Settings -> Profile" edits were
--    silently going nowhere any other part of the app actually reads from.
--    companies is missing two fields that page edits (registration_number,
--    website) — add them here for parity, then the route is fixed
--    alongside this migration to target `companies` by the caller's own id.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.companies add column if not exists registration_number text not null default '';
alter table public.companies add column if not exists website text not null default '';
alter table public.companies add column if not exists updated_by uuid references public.users(id) on delete set null;

-- One-time backfill so an existing single-tenant install's company #1
-- doesn't lose whatever was already in company_profile.
update public.companies c
set registration_number = coalesce(nullif(cp.registration_number, ''), c.registration_number),
    website = coalesce(nullif(cp.website, ''), c.website)
from public.company_profile cp
where c.id = (select id from public.companies order by created_at asc limit 1)
  and cp.id = true;
