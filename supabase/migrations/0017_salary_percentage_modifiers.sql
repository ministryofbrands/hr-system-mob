-- Salary % modifiers: two independent, additive-percentage adjustments to
-- basic pay, applied at payroll sync time in app/api/payroll/route.ts and
-- app/api/employees/[id]/route.ts's mini-sync.
--
-- 1. Education qualification bump — a configurable percentage keyed by
--    the qualification text stored on users.education_qualification, e.g.
--    "PhD" -> +20%. HR Director/Super Admin configure the percentages;
--    HR Admin+ set an individual employee's qualification via the normal
--    employee edit endpoint.
-- 2. Disciplinary deduction — one row per issue raised against an
--    employee, each with its own salary_impact_percentage. All *active*
--    rows for an employee are summed (capped at 50%) at payroll time, so
--    multiple concurrent issues compound rather than overwrite each other.

alter table public.users add column if not exists education_qualification text;

create table if not exists public.education_salary_adjustments (
  id uuid primary key default gen_random_uuid(),
  qualification text not null unique,
  adjustment_percentage numeric not null default 0,
  description text,
  created_at timestamp default now(),
  updated_at timestamp default now(),
  updated_by uuid references public.users(id)
);

alter table public.education_salary_adjustments enable row level security;

create policy "everyone_read_education_adjustments" on public.education_salary_adjustments
  for select using (true);

create policy "director_manage_education_adjustments" on public.education_salary_adjustments
  for all using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_director', 'super_admin'))
  );

-- NOTE: NOT EXISTS instead of "on conflict (qualification)" — 0027 later
-- drops the plain qualification unique constraint for a company-scoped
-- (company_id, qualification) index, so an ON CONFLICT target here would
-- fail with 42P10 if this folder is re-run against a database where 0027
-- has already applied.
insert into public.education_salary_adjustments (qualification, adjustment_percentage, description)
select v.qualification, v.adjustment_percentage, v.description
from (values
  ('PhD', 20, 'Doctoral degree'),
  ('Master''s Degree', 12, 'Postgraduate degree'),
  ('Bachelor''s Degree', 6, 'Undergraduate degree'),
  ('Diploma', 3, 'Diploma-level qualification'),
  ('Certificate', 1, 'Certificate-level qualification'),
  ('No Formal Qualification', 0, 'No qualification on file')
) as v(qualification, adjustment_percentage, description)
where not exists (
  select 1 from public.education_salary_adjustments existing where existing.qualification = v.qualification
);

create table if not exists public.disciplinary_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  issue_type text not null, -- 'Attendance' | 'Conduct' | 'Performance' | 'Policy Violation' | 'Other'
  severity text not null default 'Minor', -- 'Minor' | 'Moderate' | 'Severe'
  description text,
  salary_impact_percentage numeric not null default 0,
  status text not null default 'active', -- 'active' | 'resolved'
  effective_from date not null default current_date,
  effective_until date,
  issued_by uuid references public.users(id),
  issued_by_name text,
  resolved_by uuid references public.users(id),
  resolved_at timestamp,
  created_at timestamp default now()
);

create index if not exists idx_disciplinary_records_user on public.disciplinary_records(user_id);
create index if not exists idx_disciplinary_records_status on public.disciplinary_records(status);

alter table public.disciplinary_records enable row level security;

create policy "employee_read_own_disciplinary" on public.disciplinary_records
  for select using (user_id = auth.uid());

create policy "hr_manage_disciplinary" on public.disciplinary_records
  for all using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_admin', 'hr_director', 'super_admin'))
  );

-- Payslip line items for the two modifiers, so each payslip shows exactly
-- how it was built rather than folding the adjustment silently into basic.
alter table public.payslips add column if not exists qualification_allowance numeric not null default 0;
alter table public.payslips add column if not exists disciplinary_deduction numeric not null default 0;
