-- Migration: 0063_employee_exit_24h_revocation.sql
-- Description: Database schema for 24-Hour Automatic Employee Access Revocation,
--              exit audit tracking, relieving letters, and account status enforcement.

-- 1. Extend users table for access revocation & employment status
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS login_enabled BOOLEAN DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS employment_status TEXT DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS revoked_at TIMESTAMPTZ;

-- Ensure employment_status constraint
DO $$ 
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_employment_status_check'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_employment_status_check 
      CHECK (employment_status IN ('ACTIVE', 'ON_LEAVE', 'NOTICE_PERIOD', 'RELIEVED', 'TERMINATED'));
  END IF;
END $$;

-- 2. Extend offboarding table for 24-Hour revocation tracking & letter data
ALTER TABLE public.offboarding
  ADD COLUMN IF NOT EXISTS exit_completed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS revocation_deadline TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS actual_revocation_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS account_revocation_status TEXT DEFAULT 'PENDING_REVOCATION',
  ADD COLUMN IF NOT EXISTS revocation_method TEXT,
  ADD COLUMN IF NOT EXISTS revocation_retry_count INT DEFAULT 0,
  ADD COLUMN IF NOT EXISTS revocation_error TEXT,
  ADD COLUMN IF NOT EXISTS revocation_job_id TEXT,
  ADD COLUMN IF NOT EXISTS relieving_letter_number TEXT,
  ADD COLUMN IF NOT EXISTS notice_period_days INT DEFAULT 30,
  ADD COLUMN IF NOT EXISTS effective_date DATE;

-- Indexes for ultra-fast background job queries
CREATE INDEX IF NOT EXISTS idx_offboarding_revocation_deadline 
  ON public.offboarding (account_revocation_status, revocation_deadline)
  WHERE account_revocation_status = 'PENDING_REVOCATION';

CREATE INDEX IF NOT EXISTS idx_users_login_enabled 
  ON public.users (login_enabled, account_status);
