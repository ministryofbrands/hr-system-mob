-- Salary Suggestions Table: HR can set suggested salary ranges by position/role
create table if not exists public.salary_suggestions (
  id uuid primary key default gen_random_uuid(),
  position text not null unique,
  role text,
  min_salary numeric not null,
  suggested_salary numeric not null,
  max_salary numeric not null,
  currency text default 'LKR',
  description text,
  created_at timestamp default now(),
  updated_at timestamp default now(),
  updated_by uuid references public.users(id)
);

alter table public.salary_suggestions enable row level security;

-- HR Director and Super Admin can manage salary suggestions
create policy "hr_director_update_salary_suggestions" on public.salary_suggestions
  for update using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_director', 'super_admin'))
  );

create policy "hr_admin_read_salary_suggestions" on public.salary_suggestions
  for select using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_admin', 'hr_director', 'super_admin'))
  );

create policy "employee_read_salary_suggestions" on public.salary_suggestions
  for select using (true);

-- Leave Deduction Customization Table
create table if not exists public.leave_deduction_settings (
  id uuid primary key default gen_random_uuid(),
  leave_type text not null,
  deduction_type text not null, -- 'percentage' | 'fixed_amount'
  deduction_value numeric not null,
  description text,
  is_active boolean default true,
  created_at timestamp default now(),
  updated_at timestamp default now(),
  updated_by uuid references public.users(id),
  unique(leave_type, deduction_type)
);

alter table public.leave_deduction_settings enable row level security;

create policy "hr_director_manage_deductions" on public.leave_deduction_settings
  for all using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_director', 'super_admin'))
  );

create policy "hr_admin_read_deductions" on public.leave_deduction_settings
  for select using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_admin', 'hr_director', 'super_admin'))
  );

-- Track leave deductions per employee per month
create table if not exists public.leave_deduction_tracking (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  leave_request_id uuid references public.leave_requests(id),
  month text not null,
  year integer not null,
  leave_type text not null,
  days_taken integer not null,
  deduction_amount numeric not null,
  deduction_type text not null, -- 'percentage' | 'fixed_amount'
  customized_by uuid references public.users(id),
  customized_at timestamp,
  notes text,
  created_at timestamp default now(),
  updated_at timestamp default now()
);

alter table public.leave_deduction_tracking enable row level security;

create policy "employees_read_own_deductions" on public.leave_deduction_tracking
  for select using (user_id = auth.uid());

create policy "hr_read_all_deductions" on public.leave_deduction_tracking
  for select using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_admin', 'hr_director', 'super_admin'))
  );

create policy "hr_update_deductions" on public.leave_deduction_tracking
  for update using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_admin', 'hr_director', 'super_admin'))
  );

-- Default leave deduction settings (adjustable by HR).
-- NOTE: NOT EXISTS instead of "on conflict (leave_type, deduction_type)" —
-- 0027_close_remaining_tenant_gaps.sql later drops that constraint in favor
-- of a company-scoped (company_id, leave_type, deduction_type) index, so an
-- ON CONFLICT target here would fail with 42P10 if this folder is re-run
-- against a database where 0027 has already applied.
insert into public.leave_deduction_settings (leave_type, deduction_type, deduction_value, description)
select v.leave_type, v.deduction_type, v.deduction_value, v.description
from (values
  ('Annual', 'percentage', 100, 'Full salary deduction for annual leave beyond balance'),
  ('Casual', 'percentage', 100, 'Full salary deduction for casual leave beyond balance'),
  ('Medical', 'fixed_amount', 0, 'No deduction for medical leave')
) as v(leave_type, deduction_type, deduction_value, description)
where not exists (
  select 1 from public.leave_deduction_settings existing
  where existing.leave_type = v.leave_type and existing.deduction_type = v.deduction_type
);

-- Insert common salary suggestions by position.
-- NOTE: NOT EXISTS instead of "on conflict (position)" — 0027 later drops
-- the plain position unique constraint for a company-scoped
-- (company_id, position) index, so an ON CONFLICT target here would fail
-- with 42P10 if this folder is re-run against a database where 0027 has
-- already applied.
insert into public.salary_suggestions (position, min_salary, suggested_salary, max_salary, description)
select v.position, v.min_salary, v.suggested_salary, v.max_salary, v.description
from (values
  ('Junior Developer', 60000, 80000, 120000, 'Entry-level software engineer'),
  ('Senior Developer', 150000, 200000, 280000, 'Experienced software engineer'),
  ('Frontend Developer', 80000, 120000, 160000, 'Frontend specialist'),
  ('Backend Developer', 100000, 150000, 200000, 'Backend/API specialist'),
  ('DevOps Engineer', 120000, 160000, 220000, 'Infrastructure and deployment specialist'),
  ('UI/UX Designer', 80000, 110000, 150000, 'User interface and experience designer'),
  ('Product Manager', 150000, 200000, 280000, 'Product management and strategy'),
  ('HR Manager', 100000, 140000, 180000, 'Human resources management'),
  ('Finance Manager', 120000, 160000, 220000, 'Financial management and analysis'),
  ('Operations Manager', 100000, 140000, 190000, 'Operations and process management'),
  ('Quality Assurance', 70000, 100000, 140000, 'QA and testing specialist'),
  ('Business Analyst', 90000, 130000, 170000, 'Business analysis and requirements'),
  ('Data Analyst', 100000, 140000, 190000, 'Data analysis and reporting'),
  ('Marketing Specialist', 80000, 110000, 150000, 'Marketing and communications'),
  ('Sales Executive', 70000, 100000, 150000, 'Sales and business development')
) as v(position, min_salary, suggested_salary, max_salary, description)
where not exists (
  select 1 from public.salary_suggestions existing where existing.position = v.position
);

-- Create index for performance
create index if not exists idx_salary_suggestions_position on public.salary_suggestions(position);
create index if not exists idx_leave_deduction_tracking_user_month on public.leave_deduction_tracking(user_id, year, month);
create index if not exists idx_leave_deduction_settings_active on public.leave_deduction_settings(is_active) where is_active;
