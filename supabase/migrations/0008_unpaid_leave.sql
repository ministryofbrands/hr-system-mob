-- Leave-beyond-allowance becomes unpaid and deducts from salary.
-- Submitting leave no longer hard-rejects once the balance for that type
-- runs out — the overage is tracked as `unpaid_days` on the request and
-- deducted from the employee's next processed payslip.

alter table public.leave_requests add column if not exists unpaid_days numeric not null default 0;

alter table public.payslips add column if not exists unpaid_days numeric not null default 0;
alter table public.payslips add column if not exists unpaid_deduction numeric not null default 0;
