-- Storage buckets for avatar photos and employee documents.
-- Run after 0001_init.sql.

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

insert into storage.buckets (id, name, public)
values ('documents', 'documents', false)
on conflict (id) do nothing;

-- avatars: anyone signed in can read (bucket is public anyway, but this
-- keeps writes locked down); a user can only upload/replace their own
-- avatar, named `${user_id}/...`.
drop policy if exists avatars_read on storage.objects;
create policy avatars_read on storage.objects for select
  using (bucket_id = 'avatars');

drop policy if exists avatars_write_own on storage.objects;
create policy avatars_write_own on storage.objects for insert
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.jwt_sub()::text);

drop policy if exists avatars_update_own on storage.objects;
create policy avatars_update_own on storage.objects for update
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.jwt_sub()::text);

-- documents: private bucket. Owner or HR/Admin can read; only HR/Admin
-- upload (documents are typically issued by the company: contracts,
-- certifications, warning letters, etc.).
drop policy if exists documents_read on storage.objects;
create policy documents_read on storage.objects for select
  using (
    bucket_id = 'documents'
    and (
      (storage.foldername(name))[1] = public.jwt_sub()::text
      or public.jwt_app_role() in ('hr', 'admin')
    )
  );

drop policy if exists documents_write_hr on storage.objects;
create policy documents_write_hr on storage.objects for insert
  with check (bucket_id = 'documents' and public.jwt_app_role() in ('hr', 'admin'));
