-- Adds a budgeted salary range to job postings so HR can see recruitment
-- cost alongside headcount, and folds an average across open postings into
-- recruitment_summary() (the function powering the "Recruitment" dashboard
-- widget for both HR Admin and HR Director) so the dashboard doesn't need
-- a second round trip.
alter table public.job_postings add column if not exists salary_min numeric;
alter table public.job_postings add column if not exists salary_max numeric;

-- recruitment_summary()'s OUT parameters change here (0011 defined it with
-- 2 columns; this version adds 2 more), and Postgres won't let
-- CREATE OR REPLACE change a function's return row type — it must be
-- dropped first.
drop function if exists public.recruitment_summary();

create or replace function public.recruitment_summary()
returns table(
  open_postings bigint,
  active_candidates bigint,
  avg_salary_min numeric,
  avg_salary_max numeric
)
language sql stable as $$
  select
    (select count(*) from public.job_postings where status = 'open'),
    (select count(*) from public.candidates c join public.job_postings p on p.id = c.job_posting_id
       where p.status = 'open' and c.stage not in ('hired', 'rejected')),
    (select round(avg(salary_min), 2) from public.job_postings where status = 'open' and salary_min is not null),
    (select round(avg(salary_max), 2) from public.job_postings where status = 'open' and salary_max is not null);
$$;

grant execute on function public.recruitment_summary() to authenticated, anon;
