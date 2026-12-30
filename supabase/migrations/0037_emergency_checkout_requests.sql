-- Emergency Checkout Requests table & RLS policies
create table if not exists emergency_checkout_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references companies(id) on delete cascade,
  user_id uuid references users(id) on delete cascade not null,
  date text not null,
  request_time text not null,
  reason text not null,
  proof_url text,
  proof_description text,
  status text not null default 'Pending' check (status in ('Pending', 'Approved', 'Rejected')),
  approved_by uuid references users(id) on delete set null,
  approved_at timestamptz,
  rejection_note text,
  created_at timestamptz not null default now()
);

alter table emergency_checkout_requests enable row level security;

-- Users read own requests
drop policy if exists "Users read own emergency checkout requests" on emergency_checkout_requests;
create policy "Users read own emergency checkout requests"
  on emergency_checkout_requests for select
  using (user_id = auth.uid());

-- Users insert own requests
drop policy if exists "Users insert own emergency checkout requests" on emergency_checkout_requests;
create policy "Users insert own emergency checkout requests"
  on emergency_checkout_requests for insert
  with check (user_id = auth.uid());

-- HR / Admins manage company requests
drop policy if exists "HR / Admins manage company emergency checkout requests" on emergency_checkout_requests;
create policy "HR / Admins manage company emergency checkout requests"
  on emergency_checkout_requests for all
  using (
    exists (
      select 1 from users u
      where u.id = auth.uid()
        and u.company_id = emergency_checkout_requests.company_id
        and u.role in ('hr_admin', 'hr_director', 'super_admin')
    )
  );
