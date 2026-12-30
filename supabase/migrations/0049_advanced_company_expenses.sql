-- Migration 0049: Add advanced vendor, reference, tax amount, and approval fields to company_expenses
alter table public.company_expenses
  add column if not exists vendor_name text,
  add column if not exists reference_no text,
  add column if not exists tax_amount numeric(12,2) default 0.00,
  add column if not exists approved_by_id uuid references public.users(id) on delete set null;
