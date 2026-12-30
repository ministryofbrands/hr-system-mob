-- Richer employee fields: start date, employment type, base salary.
-- manager_id already exists (0001_init.sql) and is reused for the org chart.

alter table public.users
  add column if not exists start_date date,
  add column if not exists employment_type text not null default 'full_time'
    check (employment_type in ('full_time', 'part_time', 'contract', 'intern')),
  add column if not exists base_salary numeric;

create index if not exists users_manager_id_idx on public.users(manager_id);
