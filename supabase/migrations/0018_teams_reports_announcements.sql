-- 0018: Teams (group/team allocation), persisted cross-role Reports, and
-- role-targeted Announcements for the sidebar.

-- ─────────────────────────────────────────────────────────────────────────
-- teams — HR Admin/Director create teams with a designated lead; employees
-- get assigned into them ("group/team allocation").
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  department text not null default 'General',
  description text not null default '',
  lead_id uuid references public.users(id) on delete set null,
  created_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists teams_lead_id_idx on public.teams(lead_id);

create table if not exists public.team_members (
  team_id uuid not null references public.teams(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  added_by uuid references public.users(id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (team_id, user_id)
);
-- One team per person at a time keeps "which team is X on" unambiguous
-- across the app (Teams page, reports, future team-scoped views).
create unique index if not exists team_members_one_team_per_user on public.team_members(user_id);

drop trigger if exists teams_set_updated_at on public.teams;
create trigger teams_set_updated_at before update on public.teams
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────
-- reports — persisted, cross-role-visible snapshots generated from the
-- Reports page. Distinct from the lighter ad-hoc notify-only "Send report"
-- action already on the HR Admin dashboard (app/api/reports/send), which
-- is left as-is for that quick-ping use case.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  note text not null default '',
  target_roles text[] not null default '{}',
  snapshot jsonb not null default '{}'::jsonb,
  generated_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists reports_created_at_idx on public.reports(created_at desc);

-- ─────────────────────────────────────────────────────────────────────────
-- announcements — role-targeted banner surfaced in the sidebar.
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  body text not null,
  roles text[] not null default '{super_admin,hr_director,hr_admin,employee}',
  created_by uuid references public.users(id) on delete set null,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists announcements_created_at_idx on public.announcements(created_at desc);

-- ─────────────────────────────────────────────────────────────────────────
-- RLS — same posture as 0001/0007: application code (service role) is the
-- primary gate, these policies are the second layer of defense.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.reports enable row level security;
alter table public.announcements enable row level security;

-- teams/team_members: readable by everyone (so an employee can see their
-- own team + lead); only HR Admin/Director/Super Admin can write.
drop policy if exists teams_select on public.teams;
create policy teams_select on public.teams for select using (true);

drop policy if exists teams_write on public.teams;
create policy teams_write on public.teams for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

drop policy if exists team_members_select on public.team_members;
create policy team_members_select on public.team_members for select using (true);

drop policy if exists team_members_write on public.team_members;
create policy team_members_write on public.team_members for all
  using (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

-- reports: visible to whoever generated it, Super Admin, or anyone whose
-- role is in target_roles; only HR-tier roles can generate one.
drop policy if exists reports_select on public.reports;
create policy reports_select on public.reports for select
  using (
    jwt_app_role() = 'super_admin'
    or generated_by = jwt_sub()
    or jwt_app_role() = any(target_roles)
  );

drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert
  with check (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin'));

-- announcements: visible to anyone whose role is targeted; only HR
-- Director/Super Admin can post (keeps the banner a trusted channel).
drop policy if exists announcements_select on public.announcements;
create policy announcements_select on public.announcements for select
  using (jwt_app_role() = any(roles));

drop policy if exists announcements_write on public.announcements;
create policy announcements_write on public.announcements for all
  using (jwt_app_role() in ('hr_director', 'super_admin'))
  with check (jwt_app_role() in ('hr_director', 'super_admin'));
