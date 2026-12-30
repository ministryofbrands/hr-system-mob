-- 0075_add_short_deduction_to_payslips.sql
-- Add short_deduction (cash/till/inventory shortage deduction) column to payslips

alter table payslips
  add column if not exists short_deduction numeric not null default 0;
