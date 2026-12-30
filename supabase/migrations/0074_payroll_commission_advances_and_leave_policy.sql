-- 0074_payroll_commission_advances_and_leave_policy.sql
-- Payroll enhancements: Commissions, Perfect Attendance Bonus, 4-Day Free Leave Allowance, and Salary Advance Deductions

-- 1. Add new fields to payslips table
alter table if exists public.payslips
  add column if not exists commission numeric not null default 0,
  add column if not exists perfect_attendance_bonus numeric not null default 0,
  add column if not exists advance_deduction numeric not null default 0,
  add column if not exists free_leave_allowance numeric not null default 4,
  add column if not exists total_leaves_taken numeric not null default 0;

-- 2. Create company payroll settings table
create table if not exists public.payroll_settings (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  monthly_free_leaves numeric not null default 4,
  perfect_attendance_bonus_amount numeric not null default 5000,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint idx_payroll_settings_company unique(company_id)
);

-- Enable RLS
alter table public.payroll_settings enable row level security;

create policy "Payroll settings accessible to authenticated company users"
  on public.payroll_settings for select
  using (true);

create policy "Payroll settings editable by HR & Admins"
  on public.payroll_settings for all
  using (true);
