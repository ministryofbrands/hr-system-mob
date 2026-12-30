-- ====================================================================
-- MIGRATION: 0061_world_best_hr_suite.sql
-- Description: Database tables for AI Talent Match, E-Signatures, 
--              Employee Kudos Feed, Daily Pulse Checks, and LMS Suite.
-- ====================================================================

-- 1. AI Candidate Match & Resume Analysis Table
CREATE TABLE IF NOT EXISTS public.candidate_ai_scores (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id TEXT NOT NULL,
    job_title TEXT NOT NULL,
    match_score INT NOT NULL DEFAULT 85,
    matching_skills TEXT[] DEFAULT '{}',
    missing_skills TEXT[] DEFAULT '{}',
    ai_recommendation TEXT DEFAULT 'Strong Fit',
    executive_summary TEXT,
    company_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. E-Signed Documents Table
CREATE TABLE IF NOT EXISTS public.signed_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    document_type TEXT NOT NULL DEFAULT 'Offer Letter',
    title TEXT NOT NULL,
    recipient_name TEXT NOT NULL,
    recipient_email TEXT NOT NULL,
    signature_data_url TEXT NOT NULL,
    signed_at TIMESTAMPTZ DEFAULT NOW(),
    ip_address TEXT DEFAULT '127.0.0.1',
    company_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Employee Kudos & Recognition Feed Table
CREATE TABLE IF NOT EXISTS public.employee_kudos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    recipient_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    badge_type TEXT NOT NULL DEFAULT 'Star Teammate',
    message TEXT NOT NULL,
    likes_count INT DEFAULT 0,
    company_id TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Daily Mood Pulse Tracker Table
CREATE TABLE IF NOT EXISTS public.daily_pulse_checks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    mood_score INT NOT NULL DEFAULT 5, -- 1 to 5 scale
    mood_label TEXT NOT NULL DEFAULT 'Good', -- Excited, Good, Neutral, Stressed, Burnt Out
    notes TEXT,
    company_id TEXT,
    check_date DATE DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, check_date)
);

-- 5. LMS Courses Catalog Table
CREATE TABLE IF NOT EXISTS public.lms_courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'Compliance',
    description TEXT,
    duration_minutes INT DEFAULT 45,
    modules_count INT DEFAULT 4,
    instructor TEXT DEFAULT 'HR Training Team',
    thumbnail_color TEXT DEFAULT 'from-blue-600 to-indigo-700',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. LMS User Enrollments & Certifications Table
CREATE TABLE IF NOT EXISTS public.lms_enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    course_id UUID REFERENCES public.lms_courses(id) ON DELETE CASCADE,
    progress_percentage INT DEFAULT 0,
    status TEXT DEFAULT 'In Progress', -- In Progress, Completed
    score INT DEFAULT 0,
    certificate_id TEXT,
    completed_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE(user_id, course_id)
);

-- Indexes for lightning fast queries
CREATE INDEX IF NOT EXISTS idx_candidate_ai_candidate_id ON public.candidate_ai_scores(candidate_id);
CREATE INDEX IF NOT EXISTS idx_signed_documents_user ON public.signed_documents(user_id);
CREATE INDEX IF NOT EXISTS idx_kudos_recipient ON public.employee_kudos(recipient_id);
CREATE INDEX IF NOT EXISTS idx_daily_pulse_user_date ON public.daily_pulse_checks(user_id, check_date);
CREATE INDEX IF NOT EXISTS idx_lms_enrollments_user ON public.lms_enrollments(user_id);
