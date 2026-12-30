-- 0024: Company Settings — managed reference lists for the Super Admin /
-- HR Director "Company Settings" hub: Departments, Branches, Designations,
-- Employment Types, Work Shifts, Holidays, and Leave Types.
--
-- These are additive, opt-in reference lists. Existing free-text fields
-- (users.department, users.title, users.employment_type) are left exactly
-- as-is — nothing here is a breaking migration. The intent is that new
-- dropdowns in the UI read from these tables going forward, while old data
-- keeps working untouched.

-- ─────────────────────────────────────────────────────────────────────────
-- company_profile — single-row table for the org's own details.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.company_profile (
  id boolean primary key default true,          -- singleton row, id is always true
  name text not null default 'My Company',
  legal_name text not null default '',
  registration_number text not null default '',
  industry text not null default '',
  website text not null default '',
  support_email text not null default '',
  phone text not null default '',
  address text not null default '',
  logo_url text not null default '',
  updated_by uuid references public.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint company_profile_singleton check (id)
);
insert into public.company_profile (id) values (true) on conflict (id) do nothing;

-- ─────────────────────────────────────────────────────────────────────────
-- departments / branches / designations / employment_types — simple named
-- lookup lists, each with an active flag rather than hard delete (in-use
-- values shouldn't vanish out from under existing employee records).
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text not null default '',
  active boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists departments_name_unique on public.departments (lower(name));

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null default '',
  city text not null default '',
  active boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists branches_name_unique on public.branches (lower(name));

create table if not exists public.designations (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  department text not null default '',
  active boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists designations_title_unique on public.designations (lower(title));

create table if not exists public.employment_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null,                            -- maps to users.employment_type enum values
  active boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists employment_types_code_unique on public.employment_types (lower(code));

-- ─────────────────────────────────────────────────────────────────────────
-- work_shifts — named shift with start/end time.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.work_shifts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  start_time time not null,
  end_time time not null,
  grace_minutes int not null default 0,
  active boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists work_shifts_name_unique on public.work_shifts (lower(name));

-- ─────────────────────────────────────────────────────────────────────────
-- holidays — company-wide holiday calendar.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.holidays (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  date date not null,
  recurring_annually boolean not null default false,
  notes text not null default '',
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists holidays_date_idx on public.holidays (date);

-- ─────────────────────────────────────────────────────────────────────────
-- leave_types — configurable leave categories (beyond the fixed
-- annual/casual/medical balances already on users). Each carries a default
-- annual allotment used only as a suggestion when onboarding new leave
-- policies — it does not itself grant balances.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.leave_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_annual_days numeric not null default 0,
  paid boolean not null default true,
  requires_approval boolean not null default true,
  active boolean not null default true,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index if not exists leave_types_name_unique on public.leave_types (lower(name));

-- ─────────────────────────────────────────────────────────────────────────
-- RLS: everyone signed in can read these (dropdowns need them everywhere);
-- only HR Admin/Director/Super Admin can write. Company profile follows
-- the same read-all pattern but restricts writes to Director/Super Admin.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.company_profile enable row level security;
alter table public.departments enable row level security;
alter table public.branches enable row level security;
alter table public.designations enable row level security;
alter table public.employment_types enable row level security;
alter table public.work_shifts enable row level security;
alter table public.holidays enable row level security;
alter table public.leave_types enable row level security;

drop policy if exists company_profile_select on public.company_profile;
create policy company_profile_select on public.company_profile for select using (true);
drop policy if exists company_profile_write on public.company_profile;
create policy company_profile_write on public.company_profile for update
  using (jwt_app_role() in ('hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_director', 'super_admin'));

drop policy if exists departments_select on public.departments;
create policy departments_select on public.departments for select using (true);
drop policy if exists departments_write on public.departments;
create policy departments_write on public.departments for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists branches_select on public.branches;
create policy branches_select on public.branches for select using (true);
drop policy if exists branches_write on public.branches;
create policy branches_write on public.branches for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists designations_select on public.designations;
create policy designations_select on public.designations for select using (true);
drop policy if exists designations_write on public.designations;
create policy designations_write on public.designations for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists employment_types_select on public.employment_types;
create policy employment_types_select on public.employment_types for select using (true);
drop policy if exists employment_types_write on public.employment_types;
create policy employment_types_write on public.employment_types for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists work_shifts_select on public.work_shifts;
create policy work_shifts_select on public.work_shifts for select using (true);
drop policy if exists work_shifts_write on public.work_shifts;
create policy work_shifts_write on public.work_shifts for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists holidays_select on public.holidays;
create policy holidays_select on public.holidays for select using (true);
drop policy if exists holidays_write on public.holidays;
create policy holidays_write on public.holidays for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists leave_types_select on public.leave_types;
create policy leave_types_select on public.leave_types for select using (true);
drop policy if exists leave_types_write on public.leave_types;
create policy leave_types_write on public.leave_types for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));
