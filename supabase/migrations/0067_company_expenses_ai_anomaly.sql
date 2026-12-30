-- Migration 0067: Add AI Anomaly audit columns to company_expenses table
alter table public.company_expenses
  add column if not exists ai_anomaly_flagged boolean default false,
  add column if not exists ai_anomaly_reason text;
