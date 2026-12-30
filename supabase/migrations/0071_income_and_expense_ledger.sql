-- Migration 0071: Add entry_type (Expense vs Income) to company_expenses

alter table public.company_expenses
  add column if not exists entry_type text not null default 'Expense' check (entry_type in ('Expense', 'Income'));

-- Create index for performance
create index if not exists idx_company_expenses_entry_type on public.company_expenses(entry_type);
