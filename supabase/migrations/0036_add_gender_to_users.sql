-- 0036_add_gender_to_users.sql
alter table public.users add column if not exists gender text default 'male';
