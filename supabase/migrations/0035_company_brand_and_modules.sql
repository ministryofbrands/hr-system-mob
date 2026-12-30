-- 0035: Company Branding and Modules Control
-- Adds brand_color for UI customization and active_modules JSONB for feature toggles.

alter table public.companies 
  add column if not exists brand_color text not null default '#0f172a',
  add column if not exists active_modules jsonb not null default '{"attendance": true, "leave": true, "payroll": true, "performance": true, "recruitment": true}'::jsonb;

comment on column public.companies.brand_color is 'The primary brand color for the company UI.';
comment on column public.companies.active_modules is 'Toggles for active modules/features for this company.';
