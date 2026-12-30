-- 0030: Remove the separate "Platform Admin" tier. Company creation is now
-- a capability of the existing Super Admin role rather than a distinct
-- role/flag: a super_admin account with NO company (company_id is null) is
-- the platform-level Super Admin and can create new tenant companies from
-- the same Super Admin portal; a super_admin WITH a company_id is that
-- company's own top-tier admin as before. There is no longer an
-- is_platform_admin boolean or a /platform-admin-only account type.
--
-- Safe to run any number of times.

-- ─────────────────────────────────────────────────────────────────────────
-- 1. Fold any existing platform-admin accounts into role = 'super_admin'.
--    They already have company_id = null (required by the old
--    users_company_id_required constraint), which is exactly what now
--    makes a super_admin "platform-level" going forward.
--    Guarded with a column-existence check: if 0026 only partially applied
--    on this database (companies table created but the is_platform_admin
--    column step never ran), there's nothing to migrate — skip cleanly
--    instead of erroring.
-- ─────────────────────────────────────────────────────────────────────────
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'users' and column_name = 'is_platform_admin'
  ) then
    update public.users
    set role = 'super_admin'
    where is_platform_admin = true and role <> 'super_admin';
  end if;
end $$;

-- ─────────────────────────────────────────────────────────────────────────
-- 2. Replace the company_id-required constraint: it used to exempt
--    is_platform_admin=true rows; now it exempts super_admin rows with no
--    company (same shape, driven by role instead of a separate column).
-- ─────────────────────────────────────────────────────────────────────────
alter table public.users drop constraint if exists users_company_id_required;
alter table public.users add constraint users_company_id_required
  check (company_id is not null or role = 'super_admin');

-- ─────────────────────────────────────────────────────────────────────────
-- 3. Redefine jwt_is_platform_admin() to derive from role + company_id
--    instead of a stored flag. Every RLS policy written against this
--    function (0026-0029) keeps working unchanged.
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.jwt_is_platform_admin() returns boolean language sql stable as $$
  select jwt_app_role() = 'super_admin' and jwt_company_id() is null
$$;

-- ─────────────────────────────────────────────────────────────────────────
-- 4. Drop the now-redundant column.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.users drop column if exists is_platform_admin;

comment on function public.jwt_is_platform_admin() is
  'True for a super_admin with no company_id — the platform-level Super Admin who can create new tenant companies. See 0030_merge_platform_admin_into_super_admin.sql.';
