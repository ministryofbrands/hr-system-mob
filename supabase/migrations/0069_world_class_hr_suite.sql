-- Migration 0069: World-Class HR Suite - Flight Risk, OKRs, 9-Box Grid, LMS & Certifications

-- 1. Flight Risk Columns on users table
alter table public.users
  add column if not exists ai_flight_risk_score int default 15,
  add column if not exists flight_risk_level text default 'LOW',
  add column if not exists flight_risk_factors text[] default '{}';

-- 2. OKRs & Performance Goals Table
create table if not exists public.okr_goals (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  title text not null,
  category text not null default 'Individual',
  quarter text not null default 'Q3-2026',
  target_metric numeric(12,2) default 100.00,
  current_metric numeric(12,2) default 0.00,
  status text not null default 'In Progress' check (status in ('In Progress', 'Completed', 'Behind', 'Cancelled')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- 3. 360 Performance Reviews & 9-Box Grid Table
create table if not exists public.performance_reviews (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  employee_id uuid references public.users(id) on delete cascade,
  reviewer_id uuid references public.users(id) on delete set null,
  review_period text not null default '2026-Q3',
  performance_score numeric(3,1) default 3.5, -- 1.0 to 5.0
  potential_score numeric(3,1) default 3.5,   -- 1.0 to 5.0
  nine_box_category text default 'Core Performer',
  feedback text,
  status text default 'Submitted' check (status in ('Draft', 'Submitted', 'Approved')),
  created_at timestamptz default now()
);

-- 4. LMS Training Courses Table
create table if not exists public.lms_courses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  title text not null,
  description text,
  category text default 'Onboarding',
  video_url text,
  duration_mins int default 30,
  pass_score int default 80,
  is_mandatory boolean default true,
  created_at timestamptz default now()
);

-- 5. Employee Certifications & Skill Matrix Table
create table if not exists public.employee_certifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  user_id uuid references public.users(id) on delete cascade,
  title text not null,
  issuing_body text not null,
  issue_date date,
  expiry_date date,
  status text default 'Active' check (status in ('Active', 'Expiring Soon', 'Expired')),
  proof_url text,
  created_at timestamptz default now()
);

-- Enable RLS
alter table public.okr_goals enable row level security;
alter table public.performance_reviews enable row level security;
alter table public.lms_courses enable row level security;
alter table public.employee_certifications enable row level security;

-- Permissive RLS Policies for Service Role / Authenticated Usage
create policy "okr_goals_policy" on public.okr_goals for all using (true) with check (true);
create policy "performance_reviews_policy" on public.performance_reviews for all using (true) with check (true);
create policy "lms_courses_policy" on public.lms_courses for all using (true) with check (true);
create policy "employee_certifications_policy" on public.employee_certifications for all using (true) with check (true);
