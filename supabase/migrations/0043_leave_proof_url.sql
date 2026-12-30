-- Add proof_url and proof_name to leave_requests to store medical certificates and proof attachments
alter table public.leave_requests add column if not exists proof_url text;
alter table public.leave_requests add column if not exists proof_name text;
