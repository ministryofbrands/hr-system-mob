-- Migration: 0040_wfh_review_note.sql
-- Adds review_note column to wfh_requests for HR approval/rejection feedback notes

ALTER TABLE public.wfh_requests
  ADD COLUMN IF NOT EXISTS review_note TEXT;
