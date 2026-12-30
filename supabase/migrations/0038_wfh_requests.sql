-- Migration: 0038_wfh_requests.sql
-- Adds WFH request table and wfh columns to attendance

-- 1. WFH Requests table
CREATE TABLE IF NOT EXISTS public.wfh_requests (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  company_id    UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  date          DATE NOT NULL,                        -- The WFH date requested
  reason        TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'Pending'       -- 'Pending' | 'Approved' | 'Rejected'
    CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  approved_by   UUID REFERENCES public.users(id) ON DELETE SET NULL,
  approved_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, date)                              -- one request per day per employee
);

-- 2. Add WFH columns to attendance
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS wfh_mode      BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS wfh_task_note TEXT;

-- 3. RLS on wfh_requests
ALTER TABLE public.wfh_requests ENABLE ROW LEVEL SECURITY;

-- Employees can see/insert their own requests
DROP POLICY IF EXISTS "wfh_own_select" ON public.wfh_requests;
CREATE POLICY "wfh_own_select" ON public.wfh_requests
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "wfh_own_insert" ON public.wfh_requests;
CREATE POLICY "wfh_own_insert" ON public.wfh_requests
  FOR INSERT WITH CHECK (auth.uid() = user_id);

-- HR Director / HR Admin / Super Admin can see all company requests
DROP POLICY IF EXISTS "wfh_hr_select" ON public.wfh_requests;
CREATE POLICY "wfh_hr_select" ON public.wfh_requests
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
        AND u.company_id = wfh_requests.company_id
        AND u.role IN ('hr_director', 'hr_admin', 'super_admin', 'admin', 'hr')
    )
  );

-- HR can update (approve/reject)
DROP POLICY IF EXISTS "wfh_hr_update" ON public.wfh_requests;
CREATE POLICY "wfh_hr_update" ON public.wfh_requests
  FOR UPDATE USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = auth.uid()
        AND u.company_id = wfh_requests.company_id
        AND u.role IN ('hr_director', 'hr_admin', 'super_admin', 'admin', 'hr')
    )
  );
