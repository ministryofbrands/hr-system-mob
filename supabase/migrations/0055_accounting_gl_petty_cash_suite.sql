-- Migration 0055: Enterprise Double-Entry Accounting GL, Chart of Accounts & Petty Cash Audit Suite

-- 1. Chart of Accounts Table
create table if not exists public.chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  account_code text not null,
  account_name text not null,
  account_type text not null check (account_type in (
    'Asset', 'Liability', 'Equity', 'Revenue', 'Cost of Sales',
    'Operating Expense', 'Payroll Expense', 'Tax Liability',
    'Bank Account', 'Cash Account', 'Petty Cash'
  )),
  category text,
  is_active boolean default true,
  current_balance numeric(14,2) default 0.00,
  description text,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  constraint uq_account_code_company unique(company_id, account_code)
);

-- 2. Journal Entries Table
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  entry_number text not null,
  entry_date date not null default current_date,
  reference text,
  description text,
  status text not null default 'Draft' check (status in ('Draft', 'Posted', 'Reversed')),
  total_debit numeric(14,2) default 0.00,
  total_credit numeric(14,2) default 0.00,
  created_by uuid references public.users(id) on delete set null,
  posted_by uuid references public.users(id) on delete set null,
  posted_at timestamptz,
  created_at timestamptz default now(),
  constraint uq_entry_number_company unique(company_id, entry_number)
);

-- 3. Journal Entry Lines Table
create table if not exists public.journal_entry_lines (
  id uuid primary key default gen_random_uuid(),
  journal_entry_id uuid references public.journal_entries(id) on delete cascade,
  account_id uuid references public.chart_of_accounts(id) on delete restrict,
  debit numeric(14,2) not null default 0.00 check (debit >= 0),
  credit numeric(14,2) not null default 0.00 check (credit >= 0),
  description text,
  created_at timestamptz default now()
);

-- 4. Petty Cash Vaults Table
create table if not exists public.petty_cash_vaults (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  vault_name text not null,
  custodian_id uuid references public.users(id) on delete set null,
  opening_balance numeric(12,2) default 50000.00,
  allocated_float numeric(12,2) default 100000.00,
  current_balance numeric(12,2) default 100000.00,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 5. Petty Cash Expense Modifications Audit Table
create table if not exists public.petty_cash_expense_audits (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid references public.company_expenses(id) on delete cascade,
  modified_by uuid references public.users(id) on delete set null,
  previous_amount numeric(12,2) not null,
  new_amount numeric(12,2) not null,
  reason text not null,
  modified_at timestamptz default now()
);

-- 6. Invoices & Bills Table (AR / AP)
create table if not exists public.invoices_bills (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  doc_type text not null check (doc_type in ('Invoice', 'Bill')),
  document_number text not null,
  party_name text not null,
  issue_date date not null default current_date,
  due_date date not null,
  amount numeric(14,2) not null check (amount >= 0),
  paid_amount numeric(14,2) default 0.00 check (paid_amount >= 0),
  status text not null default 'Unpaid' check (status in ('Unpaid', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled')),
  description text,
  created_at timestamptz default now()
);

-- Seed default Chart of Accounts helper function for new/existing companies
create or replace function public.seed_default_chart_of_accounts(p_company_id uuid)
returns void as $$
begin
  insert into public.chart_of_accounts (company_id, account_code, account_name, account_type, category)
  values
    (p_company_id, '1000', 'Cash on Hand / Main Vault', 'Cash Account', 'Current Assets'),
    (p_company_id, '1010', 'Petty Cash Float', 'Petty Cash', 'Current Assets'),
    (p_company_id, '1020', 'Commercial Bank Operating Account', 'Bank Account', 'Current Assets'),
    (p_company_id, '1100', 'Accounts Receivable', 'Asset', 'Current Assets'),
    (p_company_id, '2000', 'Accounts Payable', 'Liability', 'Current Liabilities'),
    (p_company_id, '2100', 'Net Salary Payable', 'Liability', 'Payroll Liabilities'),
    (p_company_id, '2110', 'EPF Payable (Employee & Employer)', 'Tax Liability', 'Payroll Liabilities'),
    (p_company_id, '2120', 'ETF Payable', 'Tax Liability', 'Payroll Liabilities'),
    (p_company_id, '2130', 'APIT / Tax Payable', 'Tax Liability', 'Payroll Liabilities'),
    (p_company_id, '3000', 'Owners Capital / Equity', 'Equity', 'Equity'),
    (p_company_id, '4000', 'Sales & Service Revenue', 'Revenue', 'Operating Income'),
    (p_company_id, '5000', 'Gross Base Salaries Expense', 'Payroll Expense', 'Labor Costs'),
    (p_company_id, '5010', 'Overtime & Allowances Expense', 'Payroll Expense', 'Labor Costs'),
    (p_company_id, '5020', 'Employer EPF Contribution Expense (12%)', 'Payroll Expense', 'Statutory Benefits'),
    (p_company_id, '5030', 'Employer ETF Contribution Expense (3%)', 'Payroll Expense', 'Statutory Benefits'),
    (p_company_id, '6000', 'Office Operations & Supplies Expense', 'Operating Expense', 'General & Admin'),
    (p_company_id, '6010', 'Travel & Petty Cash Expense', 'Operating Expense', 'General & Admin')
  on conflict (company_id, account_code) do nothing;
end;
$$ language plpgsql;

-- Automatically seed chart of accounts for existing companies
do $$
declare
  r record;
begin
  for r in select id from public.companies loop
    perform public.seed_default_chart_of_accounts(r.id);
  end loop;
end $$;
