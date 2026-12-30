-- 0027: Closes the remaining cross-tenant gaps identified in
-- MULTI_TENANT_GUIDE.md. 0026 added company_id to users + the eight
-- company-settings/teams tables and scoped `leave_requests` via RLS.
-- Everything else (payslips, goals, notifications, documents, offboarding,
-- disciplinary_records, salary_progression, employee_licenses,
-- education_*, recruitment, teams' reports/announcements, audit_log, the
-- leave-deduction/salary-suggestion settings tables) still had NO
-- company_id at all, which matters a lot here specifically because most of
-- their API routes (app/api/**) use the service-role client
-- (supabaseAdmin), which bypasses RLS entirely — so even a perfect RLS
-- policy wouldn't have helped; the route code itself has to filter.
--
-- Strategy: give every one of these tables a real company_id column
-- (rather than only scoping transitively through a join every time), and
-- back it with a BEFORE INSERT trigger that auto-derives it from whichever
-- owner/actor column the row already has (user_id, actor_id, created_by,
-- generated_by, posted_by, or updated_by — whichever is present and
-- non-null). That means:
--   1. Existing INSERT code across ~40 routes doesn't have to change to
--      start writing correct company_id values — the trigger does it.
--   2. Every SELECT in those same routes DOES still need
--      `.eq("company_id", session.companyId)` added by hand, since a
--      trigger can't retroactively scope a read. That's the accompanying
--      code change in this same batch of work.
--   3. RLS gets real company-scoped policies as a second line of defense,
--      on top of #2 — matching the "service role is primary gate, RLS is
--      second layer" posture already stated in 0001_init.sql.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. Generic auto-fill triggers.
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.sync_company_id_from_owner() returns trigger
language plpgsql as $$
declare
  owner_id uuid;
  row_json jsonb := to_jsonb(new);
begin
  if new.company_id is not null then
    return new;
  end if;
  owner_id := coalesce(
    (row_json->>'user_id')::uuid,
    (row_json->>'actor_id')::uuid,
    (row_json->>'created_by')::uuid,
    (row_json->>'generated_by')::uuid,
    (row_json->>'posted_by')::uuid,
    (row_json->>'updated_by')::uuid
  );
  if owner_id is not null then
    select company_id into new.company_id from public.users where id = owner_id;
  end if;
  return new;
end;
$$;

create or replace function public.sync_company_id_from_job_posting() returns trigger
language plpgsql as $$
begin
  if new.company_id is null and new.job_posting_id is not null then
    select company_id into new.company_id from public.job_postings where id = new.job_posting_id;
  end if;
  return new;
end;
$$;

create or replace function public.sync_company_id_from_team() returns trigger
language plpgsql as $$
begin
  if new.company_id is null and new.team_id is not null then
    select company_id into new.company_id from public.teams where id = new.team_id;
  end if;
  return new;
end;
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- 2. company_id column + backfill + trigger + index, for every table whose
--    company can be derived from a single owner/actor column already on
--    the row. Backfill runs once here against existing data; the trigger
--    keeps all future inserts correct automatically.
-- ─────────────────────────────────────────────────────────────────────────
do $$
declare
  t text;
  owner_col text;
  default_company uuid;
begin
  select id into default_company from public.companies order by created_at asc limit 1;

  -- table name -> which column identifies its owner/actor
  for t, owner_col in
    select * from (values
      ('payslips', 'user_id'),
      ('goals', 'user_id'),
      ('notifications', 'user_id'),
      ('documents', 'user_id'),
      ('offboarding', 'user_id'),
      ('salary_progression', 'user_id'),
      ('employee_licenses', 'user_id'),
      ('disciplinary_records', 'user_id'),
      ('education_qualification_approvals', 'user_id'),
      ('leave_deduction_tracking', 'user_id'),
      ('audit_log', 'actor_id'),
      ('reports', 'generated_by'),
      ('announcements', 'created_by'),
      ('job_postings', 'posted_by'),
      ('education_salary_adjustments', 'updated_by'),
      ('salary_suggestions', 'updated_by'),
      ('leave_deduction_settings', 'updated_by')
    ) as x(t, owner_col)
  loop
    execute format('alter table public.%I add column if not exists company_id uuid references public.companies(id) on delete cascade', t);
    -- Backfill from the owner column where possible.
    execute format(
      'update public.%I row set company_id = u.company_id from public.users u where row.%I = u.id and row.company_id is null',
      t, owner_col
    );
    -- Anything still null (owner column was itself null on some old row —
    -- e.g. a system-generated audit_log entry with no actor_id) falls back
    -- to the original single-tenant company rather than being left
    -- orphaned/invisible.
    execute format('update public.%I set company_id = %L where company_id is null', t, default_company);
    execute format('create index if not exists %I_company_id_idx on public.%I(company_id)', t, t);
    execute format('drop trigger if exists %I_sync_company_id on public.%I', t, t);
    execute format(
      'create trigger %I_sync_company_id before insert on public.%I for each row execute function public.sync_company_id_from_owner()',
      t, t
    );
  end loop;
end $$;

-- candidates: derives from its parent job_posting, not a direct owner column.
alter table public.candidates add column if not exists company_id uuid references public.companies(id) on delete cascade;
update public.candidates c set company_id = jp.company_id from public.job_postings jp where c.job_posting_id = jp.id and c.company_id is null;
create index if not exists candidates_company_id_idx on public.candidates(company_id);
drop trigger if exists candidates_sync_company_id on public.candidates;
create trigger candidates_sync_company_id before insert on public.candidates
  for each row execute function public.sync_company_id_from_job_posting();

-- team_members: derives from its parent team.
alter table public.team_members add column if not exists company_id uuid references public.companies(id) on delete cascade;
update public.team_members tm set company_id = t.company_id from public.teams t where tm.team_id = t.id and tm.company_id is null;
create index if not exists team_members_company_id_idx on public.team_members(company_id);
drop trigger if exists team_members_sync_company_id on public.team_members;
create trigger team_members_sync_company_id before insert on public.team_members
  for each row execute function public.sync_company_id_from_team();

-- education_salary_mapping has no owner/actor column at all (it's a
-- straight lookup table, usually only written by the 0019 seed). No
-- auto-fill trigger is possible here — app code (app/api/education-
-- adjustments, if it ever writes this table) must set company_id
-- explicitly on insert, same as it already must for departments etc.
alter table public.education_salary_mapping add column if not exists company_id uuid references public.companies(id) on delete cascade;
update public.education_salary_mapping set company_id = (select id from public.companies order by created_at asc limit 1) where company_id is null;
create index if not exists education_salary_mapping_company_id_idx on public.education_salary_mapping(company_id);

-- ─────────────────────────────────────────────────────────────────────────
-- 3. Re-scope uniqueness that was previously global to be per-company
--    (two different companies must each be able to have their own
--    "Software Engineer" salary suggestion, "PhD" adjustment, etc.).
-- ─────────────────────────────────────────────────────────────────────────
alter table public.salary_suggestions drop constraint if exists salary_suggestions_position_key;
create unique index if not exists salary_suggestions_company_position_unique on public.salary_suggestions (company_id, position);

alter table public.leave_deduction_settings drop constraint if exists leave_deduction_settings_leave_type_deduction_type_key;
create unique index if not exists leave_deduction_settings_company_type_unique on public.leave_deduction_settings (company_id, leave_type, deduction_type);

alter table public.education_salary_adjustments drop constraint if exists education_salary_adjustments_qualification_key;
create unique index if not exists education_salary_adjustments_company_qual_unique on public.education_salary_adjustments (company_id, qualification);

alter table public.education_salary_mapping drop constraint if exists education_salary_mapping_education_level_key;
create unique index if not exists education_salary_mapping_company_level_unique on public.education_salary_mapping (company_id, education_level);

-- ─────────────────────────────────────────────────────────────────────────
-- 4. RLS — company-scoped select policy on all of them (additive second
--    layer; supabaseAdmin routes remain the primary gate and are hardened
--    separately in application code alongside this migration).
-- ─────────────────────────────────────────────────────────────────────────
do $$
declare
  t text;
begin
  foreach t in array array[
    'payslips', 'goals', 'notifications', 'documents', 'offboarding',
    'salary_progression', 'employee_licenses', 'disciplinary_records',
    'education_qualification_approvals', 'leave_deduction_tracking',
    'audit_log', 'reports', 'announcements', 'job_postings', 'candidates',
    'team_members', 'education_salary_adjustments', 'education_salary_mapping',
    'salary_suggestions', 'leave_deduction_settings'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I_company_select on public.%I', t, t);
    execute format(
      'create policy %I_company_select on public.%I for select using (jwt_is_platform_admin() or company_id = jwt_company_id())',
      t, t
    );
  end loop;
end $$;

comment on function public.sync_company_id_from_owner() is
  'Auto-derives company_id from user_id/actor_id/created_by/generated_by/posted_by/updated_by on insert. See 0027_close_remaining_tenant_gaps.sql.';

-- ─────────────────────────────────────────────────────────────────────────
-- 5. recruitment_funnel()/recruitment_summary()/headcount_growth() from
--    0011/0013 aggregate across ALL companies with no scoping at all —
--    these power app/api/recruitment/funnel and app/api/analytics, both
--    called via supabaseAdmin.rpc(), which doesn't carry JWT claims, so
--    jwt_company_id() can't be used inside them. Instead they now take an
--    explicit p_company_id argument that the calling route must pass.
-- ─────────────────────────────────────────────────────────────────────────
drop function if exists public.recruitment_funnel();
create or replace function public.recruitment_funnel(p_company_id uuid)
returns table(stage text, count bigint) language sql stable as $$
  select c.stage, count(*)
  from public.candidates c
  join public.job_postings p on p.id = c.job_posting_id
  where p.status = 'open' and p.company_id = p_company_id
  group by c.stage;
$$;
grant execute on function public.recruitment_funnel(uuid) to authenticated, anon;

drop function if exists public.recruitment_summary();
create or replace function public.recruitment_summary(p_company_id uuid)
returns table(
  open_postings bigint,
  active_candidates bigint,
  avg_salary_min numeric,
  avg_salary_max numeric
)
language sql stable as $$
  select
    (select count(*) from public.job_postings where status = 'open' and company_id = p_company_id),
    (select count(*) from public.candidates c join public.job_postings p on p.id = c.job_posting_id
       where p.status = 'open' and p.company_id = p_company_id and c.stage not in ('hired', 'rejected')),
    (select round(avg(salary_min), 2) from public.job_postings where status = 'open' and company_id = p_company_id and salary_min is not null),
    (select round(avg(salary_max), 2) from public.job_postings where status = 'open' and company_id = p_company_id and salary_max is not null);
$$;
grant execute on function public.recruitment_summary(uuid) to authenticated, anon;

drop function if exists public.headcount_growth();
create or replace function public.headcount_growth(p_company_id uuid)
returns table(month_label text, hires int, cumulative_total bigint)
language sql stable as $$
  with months as (
    select date_trunc('month', current_date - (n || ' months')::interval) as month_start
    from generate_series(0, 11) as n
  ),
  hires_per_month as (
    select date_trunc('month', created_at) as month_start, count(*) as hires
    from public.users
    where deleted_at is null and company_id = p_company_id
    group by 1
  ),
  running as (
    select
      m.month_start,
      coalesce(h.hires, 0) as hires,
      sum(coalesce(h.hires, 0)) over (order by m.month_start) as cumulative_within_window
    from months m
    left join hires_per_month h on h.month_start = m.month_start
  ),
  baseline as (
    select count(*) as n from public.users
    where deleted_at is null and company_id = p_company_id
      and created_at < (select min(month_start) from months)
  )
  select
    to_char(r.month_start, 'Mon YYYY') as month_label,
    r.hires::int,
    (r.cumulative_within_window + (select n from baseline)) as cumulative_total
  from running r
  order by r.month_start asc;
$$;
grant execute on function public.headcount_growth(uuid) to authenticated, anon;

-- ─────────────────────────────────────────────────────────────────────────
-- 6. The 0003_analytics_functions.sql functions (headcount_by_department,
--    leave_by_status, leave_by_type, payroll_by_month, attendance_today,
--    documents_expiring_soon) power app/api/analytics, app/api/reports,
--    and app/api/reports/send and had ZERO tenant scoping — every one of
--    them aggregated across every company's data. attendance and
--    leave_requests have no company_id column of their own (per 0026's
--    design — scoped transitively via user_id), so these join to users
--    for that filter; payslips/documents use their own company_id column
--    from section 2 above.
-- ─────────────────────────────────────────────────────────────────────────
drop function if exists public.headcount_by_department();
create or replace function public.headcount_by_department(p_company_id uuid)
returns table(department text, count bigint) language sql stable as $$
  select department, count(*) from public.users
  where account_status = 'active' and company_id = p_company_id
  group by department order by count desc;
$$;
grant execute on function public.headcount_by_department(uuid) to authenticated, anon;

drop function if exists public.leave_by_status();
create or replace function public.leave_by_status(p_company_id uuid)
returns table(status text, count bigint) language sql stable as $$
  select l.status, count(*) from public.leave_requests l
  join public.users u on u.id = l.user_id
  where u.company_id = p_company_id
  group by l.status;
$$;
grant execute on function public.leave_by_status(uuid) to authenticated, anon;

drop function if exists public.leave_by_type();
create or replace function public.leave_by_type(p_company_id uuid)
returns table(type text, count bigint) language sql stable as $$
  select l.type, count(*) from public.leave_requests l
  join public.users u on u.id = l.user_id
  where u.company_id = p_company_id
  group by l.type;
$$;
grant execute on function public.leave_by_type(uuid) to authenticated, anon;

drop function if exists public.payroll_by_month();
create or replace function public.payroll_by_month(p_company_id uuid)
returns table(month text, year int, total_net numeric) language sql stable as $$
  select month, year, sum(net) as total_net
  from public.payslips
  where company_id = p_company_id
  group by month, year
  order by year desc
  limit 6;
$$;
grant execute on function public.payroll_by_month(uuid) to authenticated, anon;

drop function if exists public.attendance_today();
create or replace function public.attendance_today(p_company_id uuid)
returns table(status text, count bigint) language sql stable as $$
  select a.status, count(*) from public.attendance a
  join public.users u on u.id = a.user_id
  where a.date = current_date and u.company_id = p_company_id
  group by a.status;
$$;
grant execute on function public.attendance_today(uuid) to authenticated, anon;

drop function if exists public.documents_expiring_soon();
create or replace function public.documents_expiring_soon(p_company_id uuid)
returns table(id uuid, name text, expires_on date, employee_name text, employee_id uuid)
language sql stable as $$
  select d.id, d.name, d.expires_on, u.name as employee_name, u.id as employee_id
  from public.documents d
  join public.users u on u.id = d.user_id
  where d.expires_on is not null
    and d.expires_on <= (current_date + interval '30 days')
    and d.company_id = p_company_id
  order by d.expires_on asc;
$$;
grant execute on function public.documents_expiring_soon(uuid) to authenticated, anon;

-- ─────────────────────────────────────────────────────────────────────────
-- 7. attendance_overview()/recent_attendance_today() from
--    0015_attendance_overview.sql — powers app/api/attendance/today (the
--    HR "Total/Present/Late/On Leave/Absent" dashboard row), also
--    completely unscoped until now.
-- ─────────────────────────────────────────────────────────────────────────
drop function if exists public.attendance_overview();
create or replace function public.attendance_overview(p_company_id uuid)
returns table(
  total_active bigint,
  present bigint,
  late bigint,
  on_leave bigint,
  absent bigint
)
language sql stable as $$
  with active as (
    select count(*) as n from public.users
    where account_status = 'active' and deleted_at is null and company_id = p_company_id
  ),
  today_attendance as (
    select
      count(*) filter (where a.status = 'Present') as present,
      count(*) filter (where a.status = 'Late') as late
    from public.attendance a
    join public.users u on u.id = a.user_id
    where a.date = current_date and u.company_id = p_company_id
  ),
  on_leave_today as (
    select count(distinct l.user_id) as n
    from public.leave_requests l
    join public.users u on u.id = l.user_id
    where l.status = 'Approved'
      and current_date between l.from_date and l.to_date
      and u.company_id = p_company_id
  )
  select
    a.n as total_active,
    coalesce(t.present, 0) as present,
    coalesce(t.late, 0) as late,
    coalesce(l.n, 0) as on_leave,
    greatest(a.n - coalesce(t.present, 0) - coalesce(t.late, 0) - coalesce(l.n, 0), 0) as absent
  from active a, today_attendance t, on_leave_today l;
$$;
grant execute on function public.attendance_overview(uuid) to authenticated, anon;

drop function if exists public.recent_attendance_today(int);
create or replace function public.recent_attendance_today(limit_count int, p_company_id uuid)
returns table(
  user_id uuid,
  name text,
  title text,
  department text,
  avatar_url text,
  avatar_color text,
  check_in text,
  status text
)
language sql stable as $$
  select u.id, u.name, u.title, u.department, u.avatar_url, u.avatar_color, a.check_in, a.status
  from public.attendance a
  join public.users u on u.id = a.user_id
  where a.date = current_date and u.company_id = p_company_id
  order by a.check_in desc nulls last
  limit limit_count;
$$;
grant execute on function public.recent_attendance_today(int, uuid) to authenticated, anon;
