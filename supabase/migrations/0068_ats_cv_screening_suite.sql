-- Migration 0068: Live ATS Resume Parser, Match Scoring & Skill Tags
alter table public.candidates
  add column if not exists ats_match_score int default 0,
  add column if not exists parsed_skills text[] default '{}',
  add column if not exists experience_years numeric(4,1) default 0.0,
  add column if not exists parsed_summary text,
  add column if not exists raw_resume_text text;

create index if not exists idx_candidates_job_posting_ats_score 
  on public.candidates(job_posting_id, ats_match_score desc);
