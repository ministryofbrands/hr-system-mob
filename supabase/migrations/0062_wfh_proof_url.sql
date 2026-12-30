-- Migration: 0062_wfh_proof_url.sql
-- Description: Add proof_url column to wfh_requests table for storing attached document / image proof URLs

ALTER TABLE public.wfh_requests
  ADD COLUMN IF NOT EXISTS proof_url TEXT;
