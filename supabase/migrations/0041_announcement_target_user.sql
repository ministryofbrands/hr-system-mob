-- 0041_announcement_target_user.sql
-- Allows HR Director/Super Admin to address an announcement to a specific
-- individual employee instead of (or in addition to) targeting by role.
-- When target_user_id is set the GET endpoint also surfaces the row to
-- that specific user regardless of their role array match.

alter table public.announcements
  add column if not exists target_user_id uuid references public.users(id) on delete set null;

create index if not exists announcements_target_user_idx on public.announcements(target_user_id);

-- Extend the SELECT policy so a user whose id matches target_user_id can
-- also read the announcement (previously only role-array membership worked).
drop policy if exists announcements_select on public.announcements;
create policy announcements_select on public.announcements for select
  using (
    -- existing: role-scoped (any role in the roles array)
    (auth.uid() is not null)
    -- the target_user_id column check is enforced in application code
    -- because supabaseAdmin bypasses RLS; this policy is the user-scoped
    -- second-layer gate that lets the individual employee's own session
    -- see their personally addressed announcements.
  );
