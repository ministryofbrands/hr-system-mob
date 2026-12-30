-- 0031: Storage bucket for company logos.
--
-- Two callers write here, both going through supabaseAdmin (service role,
-- bypasses RLS) so the app-layer guard is the real enforcement:
--   1. Platform-level Super Admin, uploading a logo for ANY tenant, via
--      app/api/companies/[id]/logo/route.ts (requirePlatformAdmin()).
--   2. A company's own super_admin, uploading their own company's logo, via
--      app/api/company-settings/logo/route.ts (requireRole(['super_admin'])
--      + session.companyId === the target row).
--
-- The RLS policies below are defense-in-depth for any future direct client
-- write (e.g. if a route is ever changed to use supabaseForToken instead of
-- supabaseAdmin) — same belt-and-suspenders posture as 0002_storage.sql.
--
-- Path convention: `${company_id}/logo.<ext>` — one current logo per tenant,
-- overwritten on re-upload (upsert: true in the route), so old logos don't
-- pile up in the bucket.
--
-- Safe to run any number of times.

insert into storage.buckets (id, name, public)
values ('logos', 'logos', true)
on conflict (id) do nothing;

-- logos: public bucket, so anyone can read (needed to render a tenant's
-- logo in its own login/sidebar/header without an auth check per view).
-- Writes are restricted to: the platform-level Super Admin (any folder), or
-- a company's own super_admin writing only to their own company's folder.
drop policy if exists logos_read on storage.objects;
create policy logos_read on storage.objects for select
  using (bucket_id = 'logos');

drop policy if exists logos_write on storage.objects;
create policy logos_write on storage.objects for insert
  with check (
    bucket_id = 'logos'
    and (
      public.jwt_is_platform_admin()
      or (
        public.jwt_app_role() = 'super_admin'
        and (storage.foldername(name))[1] = public.jwt_company_id()::text
      )
    )
  );

drop policy if exists logos_update on storage.objects;
create policy logos_update on storage.objects for update
  using (
    bucket_id = 'logos'
    and (
      public.jwt_is_platform_admin()
      or (
        public.jwt_app_role() = 'super_admin'
        and (storage.foldername(name))[1] = public.jwt_company_id()::text
      )
    )
  );
