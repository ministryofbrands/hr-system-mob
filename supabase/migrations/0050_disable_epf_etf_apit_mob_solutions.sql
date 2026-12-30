-- Migration 0050: Disable EPF, ETF, and APIT modules for MOB Solutions company in active_modules JSONB
update public.companies
set active_modules = coalesce(active_modules, '{}'::jsonb) || '{"epf_etf": false, "apit": false}'::jsonb
where lower(name) like '%mob%' or lower(name) like '%nexa%';
