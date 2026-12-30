-- Add education qualification to users table
-- Supports multiple education levels for automatic salary calculation

alter table public.users 
add column if not exists education_qualification text 
  default 'High School' 
  check (education_qualification in ('High School', 'Diploma', 'Bachelor', 'Master', 'PhD', 'Professional Certificate'));

-- Create education_salary_mapping table for flexible salary adjustments
create table if not exists public.education_salary_mapping (
  id uuid primary key default gen_random_uuid(),
  education_level text not null unique check (education_level in ('High School', 'Diploma', 'Bachelor', 'Master', 'PhD', 'Professional Certificate')),
  salary_multiplier numeric not null default 1.0,
  base_salary numeric not null default 30000,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Enable RLS on education_salary_mapping
alter table public.education_salary_mapping enable row level security;

-- Allow HR and admins to view and update
create policy "hr_view_education_salary" on public.education_salary_mapping
  for select using (auth.jwt() ->> 'role' in ('hr', 'admin'));

create policy "hr_update_education_salary" on public.education_salary_mapping
  for update using (auth.jwt() ->> 'role' in ('hr', 'admin'));

-- Insert default education salary mappings for Sri Lanka context.
-- NOTE: this is intentionally NOT an "on conflict (education_level) do
-- update" — 0027_close_remaining_tenant_gaps.sql later drops the plain
-- education_level unique constraint and replaces it with a company-scoped
-- (company_id, education_level) index. If this whole migrations folder is
-- re-run against a database where 0027 has already applied, "on conflict
-- (education_level)" has no matching constraint to target and fails with
-- 42P10. Matching by value instead of relying on a named constraint keeps
-- this safe to run any number of times, in any order relative to 0027.
do $$
declare
  v_row record;
begin
  for v_row in
    select * from (values
      ('High School', 1.0::numeric, 35000::numeric, 'High School Education'),
      ('Diploma', 1.2::numeric, 42000::numeric, 'Diploma/Certificate'),
      ('Bachelor', 1.5::numeric, 52500::numeric, 'Bachelor Degree'),
      ('Master', 1.8::numeric, 63000::numeric, 'Master Degree'),
      ('PhD', 2.0::numeric, 70000::numeric, 'PhD/Doctorate'),
      ('Professional Certificate', 1.3::numeric, 45500::numeric, 'Professional Certification (CPA, CCNA, etc.)')
    ) as t(education_level, salary_multiplier, base_salary, description)
  loop
    update public.education_salary_mapping
      set salary_multiplier = v_row.salary_multiplier,
          base_salary = v_row.base_salary,
          description = v_row.description
      where education_level = v_row.education_level;
    if not found then
      insert into public.education_salary_mapping (education_level, salary_multiplier, base_salary, description)
      values (v_row.education_level, v_row.salary_multiplier, v_row.base_salary, v_row.description);
    end if;
  end loop;
end $$;

-- Create audit log for education changes
create table if not exists public.education_qualification_approvals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  education_qualification text not null,
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected')),
  submitted_at timestamptz not null default now(),
  reviewed_by uuid references public.users(id) on delete set null,
  reviewed_at timestamptz,
  review_notes text,
  created_at timestamptz not null default now()
);

create index if not exists education_approvals_user_id_idx on public.education_qualification_approvals(user_id);
create index if not exists education_approvals_status_idx on public.education_qualification_approvals(status);

-- Allow employees to view their own approvals
alter table public.education_qualification_approvals enable row level security;

create policy "employees_view_own_education_approval" on public.education_qualification_approvals
  for select using (auth.uid() = user_id or auth.jwt() ->> 'role' in ('hr', 'admin'));

-- Add comment to users table for education_qualification column
comment on column public.users.education_qualification is 'Education qualification level used for automatic salary calculation';
