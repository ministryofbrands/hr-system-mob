-- Migration 0078: Shortage and Damage Expenses Management for Payroll Deductions

CREATE TABLE IF NOT EXISTS public.shortage_expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    item_description TEXT NOT NULL,
    category VARCHAR(50) DEFAULT 'Equipment Damage' CHECK (category IN ('Equipment Damage', 'Cash Shortage', 'Inventory Loss', 'Vehicle Damage', 'Other')),
    incident_date DATE NOT NULL DEFAULT CURRENT_DATE,
    amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    status VARCHAR(30) DEFAULT 'Pending' CHECK (status IN ('Pending', 'Deducted in Payroll', 'Waived', 'Cancelled')),
    month VARCHAR(20),
    year INTEGER,
    notes TEXT,
    created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexing for fast queries during payroll bulk calculation
CREATE INDEX IF NOT EXISTS idx_shortage_expenses_company_user ON public.shortage_expenses(company_id, user_id, status);
CREATE INDEX IF NOT EXISTS idx_shortage_expenses_date ON public.shortage_expenses(incident_date);

-- Enable RLS
ALTER TABLE public.shortage_expenses ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view shortage expenses in their company"
    ON public.shortage_expenses
    FOR SELECT
    USING (
        company_id IN (
            SELECT company_id FROM public.users WHERE id = auth.uid()
        )
    );

CREATE POLICY "HR and Accountant can manage shortage expenses"
    ON public.shortage_expenses
    FOR ALL
    USING (
        EXISTS (
            SELECT 1 FROM public.users
            WHERE id = auth.uid()
              AND company_id = shortage_expenses.company_id
              AND role IN ('super_admin', 'hr_director', 'hr_admin', 'accountant')
        )
    );
