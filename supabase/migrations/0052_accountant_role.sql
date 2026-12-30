-- Migration 0052: Add accountant role support to public.users table check constraint
do $$
begin
  -- Drop constraint if exists
  alter table public.users drop constraint if exists users_role_check;
exception
  when undefined_object then null;
end $$;

-- Add updated check constraint allowing accountant role
alter table public.users
  add constraint users_role_check
  check (role in ('super_admin', 'system_admin', 'hr_director', 'hr_admin', 'employee', 'accountant'));
