-- Link each NexaHR account to a real Supabase Auth user (auth.users), so
-- logins/signups actually show up under Authentication -> Users in the
-- Supabase dashboard. NexaHR still owns its own session cookie and
-- password hash in public.users (that stays the source of truth for
-- sign-in) — this column is only the mapping used to keep a mirrored
-- auth.users record in sync.

alter table public.users
add column if not exists auth_user_id uuid unique references auth.users(id) on delete set null;

create index if not exists users_auth_user_id_idx on public.users(auth_user_id);
