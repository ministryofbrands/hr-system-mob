-- Migration: 0064_automatic_onboarding_offer_letter.sql
-- Description: Enable automatic Employment Offer & Appointment Letter delivery upon first user login,
--              acknowledgment tracking, and employee onboarding metadata.

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS first_login_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS offer_letter_sent BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS offer_letter_acknowledged BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS offer_letter_acknowledged_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS date_of_joining DATE DEFAULT CURRENT_DATE,
  ADD COLUMN IF NOT EXISTS probation_period_months INT DEFAULT 6,
  ADD COLUMN IF NOT EXISTS offer_letter_number TEXT;

-- Create index for quick lookup of unacknowledged offer letters on first login
CREATE INDEX IF NOT EXISTS idx_users_first_login_offer 
  ON public.users (offer_letter_acknowledged, first_login_at);
