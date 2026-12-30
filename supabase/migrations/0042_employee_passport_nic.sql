-- 0042_employee_passport_nic.sql
-- Adds passport_number and nic_number columns to the users table.

alter table public.users add column if not exists passport_number text;
alter table public.users add column if not exists nic_number text;

-- Index for fast lookup
create index if not exists users_passport_idx on public.users(passport_number) where passport_number is not null;
create index if not exists users_nic_idx on public.users(nic_number) where nic_number is not null;
