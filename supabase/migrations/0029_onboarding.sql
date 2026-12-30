-- 0029: Onboarding module. Offboarding has always had a full
-- checklist/status/approval flow (0001_init.sql); onboarding never did —
-- new hires just appeared via Employees/Import with no equivalent
-- "getting them set up" tracking. This adds the missing counterpart.

create table if not exists public.onboarding (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  initiated_by uuid references public.users(id) on delete set null,
  checklist jsonb not null default '[
    {"item": "Send welcome email", "done": false},
    {"item": "Prepare workstation & equipment", "done": false},
    {"item": "Create system accounts (email, tools)", "done": false},
    {"item": "Assign an onboarding buddy", "done": false},
    {"item": "Complete HR paperwork (contract, tax forms)", "done": false},
    {"item": "Schedule orientation session", "done": false},
    {"item": "Introduce to the team", "done": false}
  ]'::jsonb,
  status text not null default 'in_progress' check (status in ('in_progress', 'completed')),
  company_id uuid references public.companies(id) on delete cascade,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists onboarding_user_id_idx on public.onboarding(user_id);
create index if not exists onboarding_company_id_idx on public.onboarding(company_id);

-- Reuses the generic owner-derivation trigger from 0027 (derives
-- company_id from user_id automatically on insert).
drop trigger if exists onboarding_sync_company_id on public.onboarding;
create trigger onboarding_sync_company_id before insert on public.onboarding
  for each row execute function public.sync_company_id_from_owner();

drop trigger if exists onboarding_set_updated_at on public.onboarding;
-- (no updated_at column by design, mirroring offboarding — checklist
-- edits are frequent and don't need their own audit timestamp beyond
-- what audit_log already captures per-action)

alter table public.onboarding enable row level security;

-- HR tier: full access, scoped to their own company (mirrors the fixed
-- offboarding_hr policy from 0028).
drop policy if exists onboarding_hr on public.onboarding;
create policy onboarding_hr on public.onboarding for all
  using (
    jwt_is_platform_admin()
    or (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') and same_company_as_user(user_id))
  )
  with check (
    jwt_is_platform_admin()
    or (jwt_app_role() in ('hr_admin', 'hr_director', 'super_admin') and same_company_as_user(user_id))
  );

-- An employee can view (read-only) their own onboarding checklist — nice
-- for a new hire to see what's left without needing to ask HR.
drop policy if exists onboarding_select_self on public.onboarding;
create policy onboarding_select_self on public.onboarding for select
  using (user_id = jwt_sub());

comment on table public.onboarding is 'New-hire checklist, the counterpart to public.offboarding.';
