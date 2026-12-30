-- ====================================================================
-- MOB HR — WhatsApp Automated Approval Workflow Migration
-- Migration 0066: Centralized Approval Engine, Meta WhatsApp Cloud API Integration,
-- Cryptographic Token Engine, Webhook Tracking, Audit Logs & Rules Engine.
-- ====================================================================

-- 1. Approval Requests Table
CREATE TABLE IF NOT EXISTS public.approval_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE,
  request_type TEXT NOT NULL CHECK (
    request_type IN (
      'leave_request',
      'payroll_approval',
      'salary_change',
      'bank_account_change',
      'employee_termination',
      'expense_claim',
      'wfh_request',
      'purchase_request',
      'custom_approval'
    )
  ),
  title TEXT NOT NULL,
  description TEXT,
  amount NUMERIC(15, 2) DEFAULT NULL,
  high_risk BOOLEAN NOT NULL DEFAULT FALSE,
  employee_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_by_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assigned_approver_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (
    status IN (
      'Draft',
      'Pending',
      'WhatsApp Sent',
      'Viewed',
      'Approved',
      'Rejected',
      'Changes Requested',
      'Expired',
      'Cancelled'
    )
  ),
  whatsapp_delivery_status TEXT DEFAULT 'pending' CHECK (
    whatsapp_delivery_status IN ('pending', 'sent', 'delivered', 'read', 'failed')
  ),
  supporting_docs JSONB DEFAULT '[]'::jsonb,
  metadata JSONB DEFAULT '{}'::jsonb,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast lookup by approver, company, and status
CREATE INDEX IF NOT EXISTS idx_approval_requests_approver ON public.approval_requests(assigned_approver_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_company ON public.approval_requests(company_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_status ON public.approval_requests(status);
CREATE INDEX IF NOT EXISTS idx_approval_requests_req_num ON public.approval_requests(request_number);

-- 2. Approval Tokens Table (Single-use, Cryptographically Hashed)
CREATE TABLE IF NOT EXISTS public.approval_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.approval_requests(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ DEFAULT NULL,
  is_invalidated BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_tokens_hash ON public.approval_tokens(token_hash);
CREATE INDEX IF NOT EXISTS idx_approval_tokens_request ON public.approval_tokens(request_id);

-- 3. Approval Actions Table (History of decisions/comments)
CREATE TABLE IF NOT EXISTS public.approval_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.approval_requests(id) ON DELETE CASCADE,
  actor_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  action TEXT NOT NULL CHECK (action IN ('approve', 'reject', 'request_changes', 'cancel', 'resend_whatsapp')),
  comment TEXT,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_actions_request ON public.approval_actions(request_id);

-- 4. WhatsApp Messages Log Table
CREATE TABLE IF NOT EXISTS public.whatsapp_messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID REFERENCES public.approval_requests(id) ON DELETE CASCADE,
  recipient_phone TEXT NOT NULL,
  recipient_name TEXT,
  template_name TEXT,
  message_id TEXT UNIQUE, -- Meta WhatsApp Message ID (wamid...)
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('pending', 'sent', 'delivered', 'read', 'failed')),
  error_code TEXT,
  error_details TEXT,
  retry_count INT NOT NULL DEFAULT 0,
  sent_at TIMESTAMPTZ DEFAULT NOW(),
  delivered_at TIMESTAMPTZ,
  read_at TIMESTAMPTZ,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_wamid ON public.whatsapp_messages(message_id);
CREATE INDEX IF NOT EXISTS idx_whatsapp_messages_request ON public.whatsapp_messages(request_id);

-- 5. WhatsApp Webhook Events Audit Table
CREATE TABLE IF NOT EXISTS public.whatsapp_webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wamid TEXT,
  event_type TEXT NOT NULL,
  raw_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_whatsapp_webhooks_wamid ON public.whatsapp_webhook_events(wamid);

-- 6. Approval Audit Log Table (Immutable audit trail)
CREATE TABLE IF NOT EXISTS public.approval_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id UUID NOT NULL REFERENCES public.approval_requests(id) ON DELETE CASCADE,
  request_type TEXT NOT NULL,
  created_by_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  assigned_approver_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  whatsapp_message_id TEXT,
  whatsapp_delivery_status TEXT,
  link_created_at TIMESTAMPTZ,
  link_accessed_at TIMESTAMPTZ,
  action_taken_at TIMESTAMPTZ,
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  reason_or_comment TEXT,
  previous_status TEXT,
  new_status TEXT,
  ip_address TEXT,
  user_agent TEXT,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_audit_request ON public.approval_audit_logs(request_id);
CREATE INDEX IF NOT EXISTS idx_approval_audit_company ON public.approval_audit_logs(company_id);

-- 7. Approval Rules Table (Dynamic workflow engine)
CREATE TABLE IF NOT EXISTS public.approval_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  request_type TEXT NOT NULL,
  min_amount NUMERIC(15, 2) DEFAULT 0,
  max_amount NUMERIC(15, 2) DEFAULT NULL,
  department_id UUID REFERENCES public.departments(id) ON DELETE CASCADE,
  approver_role TEXT NOT NULL DEFAULT 'super_admin',
  step_order INT NOT NULL DEFAULT 1,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  company_id UUID REFERENCES public.companies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_approval_rules_company ON public.approval_rules(company_id);

-- 8. WhatsApp Configurations Table (Tenant-scoped Meta API credentials)
CREATE TABLE IF NOT EXISTS public.whatsapp_configs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL UNIQUE REFERENCES public.companies(id) ON DELETE CASCADE,
  phone_number TEXT,
  phone_number_id TEXT,
  business_account_id TEXT,
  access_token_encrypted TEXT,
  verify_token_encrypted TEXT,
  api_version TEXT DEFAULT 'v20.0',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable RLS on all newly created tables
ALTER TABLE public.approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.approval_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_configs ENABLE ROW LEVEL SECURITY;

-- Permissive authenticated read/write for tenant users (app layer enforces granular RBAC)
CREATE POLICY "Tenant users can view company approval requests"
  ON public.approval_requests FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Tenant users can insert company approval requests"
  ON public.approval_requests FOR INSERT
  WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Tenant users can update company approval requests"
  ON public.approval_requests FOR UPDATE
  USING (auth.role() = 'authenticated');

CREATE POLICY "Tenant users can access tokens"
  ON public.approval_tokens FOR ALL
  USING (auth.role() = 'authenticated');

CREATE POLICY "Tenant users can access approval actions"
  ON public.approval_actions FOR ALL
  USING (auth.role() = 'authenticated');

CREATE POLICY "Tenant users can access whatsapp messages"
  ON public.whatsapp_messages FOR ALL
  USING (auth.role() = 'authenticated');

CREATE POLICY "Tenant users can view audit logs"
  ON public.approval_audit_logs FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "Tenant users can access rules"
  ON public.approval_rules FOR ALL
  USING (auth.role() = 'authenticated');

CREATE POLICY "Tenant users can access whatsapp configs"
  ON public.whatsapp_configs FOR ALL
  USING (auth.role() = 'authenticated');
