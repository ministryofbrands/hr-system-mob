-- Two additions to the payroll module:
--
-- 1. salary_progression — a decision log for base_salary changes. HR Admin
--    (or HR Director/Super Admin) proposes a new figure for an employee;
--    only an HR Director or Super Admin can decide it. Approving a row
--    updates users.base_salary and is what "fixes" the employee's salary
--    for future payroll cycles — this is the audit trail behind that
--    number, separate from the free-form salary_suggestions range table
--    (0014) which is just a reference guide, not a per-employee decision.
--
-- 2. employee_licenses — professional/statutory license or certification
--    records per employee (license number, issuing authority, validity),
--    distinct from the generic document uploads in Supabase Storage
--    (0002) — this is structured data so expiry can be queried/reported
--    on, not just an attached file.

create table if not exists public.salary_progression (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  previous_salary numeric,
  proposed_salary numeric not null,
  change_type text not null default 'adjustment', -- 'increment' | 'promotion' | 'adjustment' | 'correction'
  reason text,
  effective_date date not null default current_date,
  status text not null default 'pending_director_approval', -- 'pending_director_approval' | 'approved' | 'rejected'
  requested_by uuid references public.users(id),
  requested_by_name text,
  decided_by uuid references public.users(id),
  decided_by_name text,
  decision_note text,
  created_at timestamp default now(),
  decided_at timestamp
);

create index if not exists idx_salary_progression_user on public.salary_progression(user_id);
create index if not exists idx_salary_progression_status on public.salary_progression(status);

alter table public.salary_progression enable row level security;

create policy "employee_read_own_salary_progression" on public.salary_progression
  for select using (user_id = auth.uid());

create policy "hr_read_all_salary_progression" on public.salary_progression
  for select using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_admin', 'hr_director', 'super_admin'))
  );

create policy "hr_admin_propose_salary_progression" on public.salary_progression
  for insert with check (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_admin', 'hr_director', 'super_admin'))
  );

create policy "director_decide_salary_progression" on public.salary_progression
  for update using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_director', 'super_admin'))
  );

create table if not exists public.employee_licenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  license_type text not null, -- e.g. 'Professional License', 'Driving License', 'Certification'
  license_name text not null,
  license_number text,
  issuing_authority text,
  issue_date date,
  expiry_date date,
  status text not null default 'active', -- 'active' | 'revoked'
  notes text,
  created_by uuid references public.users(id),
  created_at timestamp default now(),
  updated_at timestamp default now()
);

create index if not exists idx_employee_licenses_user on public.employee_licenses(user_id);
create index if not exists idx_employee_licenses_expiry on public.employee_licenses(expiry_date);

alter table public.employee_licenses enable row level security;

create policy "employee_read_own_licenses" on public.employee_licenses
  for select using (user_id = auth.uid());

create policy "hr_manage_licenses" on public.employee_licenses
  for all using (
    exists(select 1 from public.users where id = auth.uid() and role in ('hr_admin', 'hr_director', 'super_admin'))
  );
