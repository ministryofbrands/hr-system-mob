-- Migration 0065: Add overtime, notes, and company_id columns to public.attendance
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS notes TEXT,
  ADD COLUMN IF NOT EXISTS ot_hours NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ot_rate TEXT DEFAULT '1.5',
  ADD COLUMN IF NOT EXISTS ot_status TEXT DEFAULT 'None';
