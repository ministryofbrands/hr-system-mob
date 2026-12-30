-- NexaHR schema for Supabase (Postgres).
-- Run this once in the Supabase SQL Editor (or via `supabase db push`)
-- before running `npm run seed`.

create extension if not exists "pgcrypto";

-- ─────────────────────────────────────────────────────────────────────────
-- users
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  password_hash text not null,
  role text not null default 'employee' check (role in ('admin', 'hr', 'employee')),
  department text not null default 'General',
  title text not null default 'Employee',
  phone text not null default '',
  avatar_color text not null default '#6366f1',
  avatar_url text,
  leave_annual numeric not null default 14,
  leave_casual numeric not null default 7,
  leave_medical numeric not null default 7,
  manager_id uuid references public.users(id) on delete set null,

  -- Self-registration + offboarding lifecycle. 'pending' accounts cannot
  -- log in until HR/Admin approves them.
  account_status text not null default 'active'
    check (account_status in ('pending', 'active', 'rejected', 'offboarding', 'offboarded')),
  requested_role text check (requested_role in ('admin', 'hr', 'employee')),
  approved_by uuid references public.users(id) on delete set null,
  approved_at timestamptz,

  -- TOTP-based 2FA. Secret is only ever read/written server-side with the
  -- service role key, never exposed through a user-scoped query.
  mfa_enabled boolean not null default false,
  mfa_secret text,

  pref_email_notifications boolean not null default true,
  pref_leave_approval_alerts boolean not null default true,
  pref_payroll_alerts boolean not null default true,
  pref_weekly_digest boolean not null default false,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────
-- leave_requests
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.leave_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  type text not null check (type in ('Annual', 'Casual', 'Medical')),
  from_date date not null,
  to_date date not null,
  days numeric not null,
  reason text not null,
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected', 'Cancelled')),
  reviewed_by uuid references public.users(id) on delete set null,
  review_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists leave_requests_user_id_idx on public.leave_requests(user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- attendance
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  date date not null,
  check_in text,
  check_out text,
  status text not null default 'Present' check (status in ('Present', 'Late', 'Absent', 'On Leave')),
  hours numeric not null default 0,
  geo_lat double precision,
  geo_lng double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, date)
);
create index if not exists attendance_user_id_date_idx on public.attendance(user_id, date);

-- ─────────────────────────────────────────────────────────────────────────
-- payslips
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.payslips (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  month text not null,
  year int not null,
  basic numeric not null default 0,
  allowances numeric not null default 0,
  epf numeric not null default 0,
  etf numeric not null default 0,
  apit numeric not null default 0,
  net numeric not null default 0,
  status text not null default 'Processing' check (status in ('Paid', 'Processing')),
  created_at timestamptz not null default now()
);
create index if not exists payslips_user_id_idx on public.payslips(user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- goals (performance)
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  progress int not null default 0,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists goals_user_id_idx on public.goals(user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- notifications
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_id_idx on public.notifications(user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- documents (uploaded ID/certification files, stored in Supabase Storage)
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  uploaded_by uuid references public.users(id) on delete set null,
  name text not null,
  storage_path text not null,
  expires_on date,
  created_at timestamptz not null default now()
);
create index if not exists documents_user_id_idx on public.documents(user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- offboarding
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.offboarding (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  initiated_by uuid references public.users(id) on delete set null,
  reason text not null default '',
  last_working_day date,
  checklist jsonb not null default '[
    {"item": "Revoke system access", "done": false},
    {"item": "Collect company equipment", "done": false},
    {"item": "Final payroll settlement", "done": false},
    {"item": "Exit interview", "done": false}
  ]'::jsonb,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists offboarding_user_id_idx on public.offboarding(user_id);

-- ─────────────────────────────────────────────────────────────────────────
-- audit_log
-- ─────────────────────────────────────────────────────────────────────────
create table if not exists public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.users(id) on delete set null,
  actor_name text not null,
  action text not null,
  target text not null,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────────────────
-- updated_at triggers
-- ─────────────────────────────────────────────────────────────────────────
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists users_set_updated_at on public.users;
create trigger users_set_updated_at before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists leave_requests_set_updated_at on public.leave_requests;
create trigger leave_requests_set_updated_at before update on public.leave_requests
  for each row execute function public.set_updated_at();

drop trigger if exists attendance_set_updated_at on public.attendance;
create trigger attendance_set_updated_at before update on public.attendance
  for each row execute function public.set_updated_at();

-- ─────────────────────────────────────────────────────────────────────────
-- Row-Level Security
--
-- NexaHR signs its own JWTs (bcrypt + HS256, see lib/auth.ts) rather than
-- using Supabase Auth, so these policies read the caller's identity out of
-- the custom claims on that JWT: `sub` (user id) and `app_role`. For RLS to
-- see those claims, set your Supabase project's JWT secret (Authentication
-- → JWT Keys → Legacy HS256 secret) to the SAME value as JWT_SECRET in
-- .env.local. See README.md for the full walkthrough.
--
-- API routes that need to bypass RLS entirely (e.g. org-wide analytics,
-- the employee-approval queue) use the service role key deliberately, with
-- the role check done in application code first — RLS is the second layer
-- of defense, not the only one.
-- ─────────────────────────────────────────────────────────────────────────
alter table public.users enable row level security;
alter table public.leave_requests enable row level security;
alter table public.attendance enable row level security;
alter table public.payslips enable row level security;
alter table public.goals enable row level security;
alter table public.notifications enable row level security;
alter table public.documents enable row level security;
alter table public.offboarding enable row level security;
alter table public.audit_log enable row level security;

create or replace function public.jwt_sub() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid
$$;

create or replace function public.jwt_app_role() returns text language sql stable as $$
  select current_setting('request.jwt.claims', true)::json ->> 'app_role'
$$;

-- users: everyone (authenticated) can read basic directory info; HR/Admin
-- can read and update everyone; an employee can update only their own row.
drop policy if exists users_select on public.users;
create policy users_select on public.users for select
  using (true);

drop policy if exists users_update_self on public.users;
create policy users_update_self on public.users for update
  using (id = jwt_sub())
  with check (id = jwt_sub());

drop policy if exists users_update_hr on public.users;
create policy users_update_hr on public.users for update
  using (jwt_app_role() in ('hr', 'admin'));

-- leave_requests: own rows, or all rows for HR/Admin.
drop policy if exists leave_select on public.leave_requests;
create policy leave_select on public.leave_requests for select
  using (user_id = jwt_sub() or jwt_app_role() in ('hr', 'admin'));

drop policy if exists leave_insert on public.leave_requests;
create policy leave_insert on public.leave_requests for insert
  with check (user_id = jwt_sub());

drop policy if exists leave_update on public.leave_requests;
create policy leave_update on public.leave_requests for update
  using (user_id = jwt_sub() or jwt_app_role() in ('hr', 'admin'));

-- attendance: own rows, or all rows for HR/Admin.
drop policy if exists attendance_select on public.attendance;
create policy attendance_select on public.attendance for select
  using (user_id = jwt_sub() or jwt_app_role() in ('hr', 'admin'));

drop policy if exists attendance_insert on public.attendance;
create policy attendance_insert on public.attendance for insert
  with check (user_id = jwt_sub());

drop policy if exists attendance_update on public.attendance;
create policy attendance_update on public.attendance for update
  using (user_id = jwt_sub());

-- payslips: own rows, or all rows for HR/Admin (read-only from the app UI).
drop policy if exists payslips_select on public.payslips;
create policy payslips_select on public.payslips for select
  using (user_id = jwt_sub() or jwt_app_role() in ('hr', 'admin'));

-- goals: strictly own rows.
drop policy if exists goals_all on public.goals;
create policy goals_all on public.goals for all
  using (user_id = jwt_sub())
  with check (user_id = jwt_sub());

-- notifications: strictly own rows.
drop policy if exists notifications_all on public.notifications;
create policy notifications_all on public.notifications for all
  using (user_id = jwt_sub())
  with check (user_id = jwt_sub());

-- documents: own rows, or all rows for HR/Admin.
drop policy if exists documents_select on public.documents;
create policy documents_select on public.documents for select
  using (user_id = jwt_sub() or jwt_app_role() in ('hr', 'admin'));

-- offboarding: HR/Admin only.
drop policy if exists offboarding_hr on public.offboarding;
create policy offboarding_hr on public.offboarding for all
  using (jwt_app_role() in ('hr', 'admin'))
  with check (jwt_app_role() in ('hr', 'admin'));

-- audit_log: Admin only.
drop policy if exists audit_admin on public.audit_log;
create policy audit_admin on public.audit_log for select
  using (jwt_app_role() = 'admin');
