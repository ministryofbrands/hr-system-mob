-- Recruitment module: job postings + candidate pipeline. Called out as a
-- known gap in 0007_role_hierarchy.sql's comments ("recruitment need new
-- tables — not added here") — this is that table set.
--
-- Also adds headcount_growth(), a real trend line computed from actual
-- users.created_at rows (not a placeholder), for the "Employee growth
-- trend" widget on the HR Director dashboard.

-- ─────────────────────────────────────────────────────────────────────────
-- job_postings
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.job_postings (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  department text not null,
  location text not null default '',
  employment_type text not null default 'full_time'
    check (employment_type in ('full_time', 'part_time', 'contract', 'internship')),
  headcount_needed int not null default 1,
  description text not null default '',
  status text not null default 'open' check (status in ('open', 'closed')),
  posted_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists job_postings_status_idx on public.job_postings(status);

-- ─────────────────────────────────────────────────────────────────────────
-- candidates
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.candidates (
  id uuid primary key default gen_random_uuid(),
  job_posting_id uuid not null references public.job_postings(id) on delete cascade,
  name text not null,
  email text not null,
  phone text not null default '',
  resume_url text,
  stage text not null default 'applied'
    check (stage in ('applied', 'screening', 'interview', 'offer', 'hired', 'rejected')),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists candidates_job_posting_id_idx on public.candidates(job_posting_id);
create index if not exists candidates_stage_idx on public.candidates(stage);

drop trigger if exists candidates_set_updated_at on public.candidates;
create trigger candidates_set_updated_at before update on public.candidates
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────
-- RLS — recruitment is an HR-internal function, not employee-visible.
-- No policy is created for the "employee" role, so employees get zero
-- rows back (default-deny), matching how audit_log is Super-Admin-only.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.job_postings enable row level security;
alter table public.candidates enable row level security;

drop policy if exists job_postings_hr on public.job_postings;
create policy job_postings_hr on public.job_postings for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists candidates_hr on public.candidates;
create policy candidates_hr on public.candidates for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

-- ─────────────────────────────────────────────────────────────────────────
-- Analytics functions
-- ─────────────────────────────────────────────────────────────────────────

-- Candidate count per pipeline stage, across every open posting — powers
-- the "Recruitment funnel" widget (HR Director / Super Admin dashboards).
create or replace function public.recruitment_funnel()
returns table(stage text, count bigint) language sql stable as $$
  select c.stage, count(*)
  from public.candidates c
  join public.job_postings p on p.id = c.job_posting_id
  where p.status = 'open'
  group by c.stage;
$$;

-- Open postings + total active candidates in the pipeline — powers the
-- "Recruitment pipeline" widget (HR Admin dashboard).
create or replace function public.recruitment_summary()
returns table(open_postings bigint, active_candidates bigint) language sql stable as $$
  select
    (select count(*) from public.job_postings where status = 'open'),
    (select count(*) from public.candidates c join public.job_postings p on p.id = c.job_posting_id
       where p.status = 'open' and c.stage not in ('hired', 'rejected'));
$$;

-- Real month-by-month active headcount for the last 12 months, computed
-- from actual account-creation dates (a reasonable proxy for hire date in
-- this schema) — not a hardcoded or simulated trend line.
create or replace function public.headcount_growth()
returns table(month_label text, hires int, cumulative_total bigint)
language sql stable as $$
  with months as (
    select date_trunc('month', current_date - (n || ' months')::interval) as month_start
    from generate_series(0, 11) as n
  ),
  hires_per_month as (
    select date_trunc('month', created_at) as month_start, count(*) as hires
    from public.users
    where deleted_at is null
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
    -- Everyone hired before the 12-month window started, so the
    -- cumulative line starts from the real historical headcount instead
    -- of resetting to 0.
    select count(*) as n from public.users
    where deleted_at is null
      and created_at < (select min(month_start) from months)
  )
  select
    to_char(r.month_start, 'Mon YYYY') as month_label,
    r.hires::int,
    (r.cumulative_within_window + (select n from baseline)) as cumulative_total
  from running r
  order by r.month_start asc;
$$;

grant execute on function public.recruitment_funnel() to authenticated, anon;
grant execute on function public.recruitment_summary() to authenticated, anon;
grant execute on function public.headcount_growth() to authenticated, anon;

-- ─────────────────────────────────────────────────────────────────────────
-- Give HR Admin the ability to manage postings/candidates by default.
-- HR Director and Super Admin see the read-only analytics widgets above
-- regardless of this table (Super Admin is implicit-all; HR Director's
-- dashboard reads recruitment_funnel()/headcount_growth() directly, not
-- gated by this specific permission).
-- ─────────────────────────────────────────────────────────────────────────
insert into public.role_permissions (role, permission)
values ('hr_admin', 'recruitment.manage')
on conflict do nothing;
