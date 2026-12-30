-- Adds an `overtime` field alongside `allowances` and `bonus` so HR
-- Admin / HR Director / Super Admin can pay out overtime for the current
-- cycle before finalizing payroll. Editable via PATCH /api/payroll/[id]
-- while the payslip is still pending — once finalized ("Paid"), it's
-- locked, same rule as allowances/bonus (see 0009_payroll_bonus.sql).
alter table public.payslips add column if not exists overtime numeric not null default 0;
