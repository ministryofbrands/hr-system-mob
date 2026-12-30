import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let budgetQuery = supabaseAdmin.from("department_budgets").select("*");
    let expQuery = supabaseAdmin.from("company_expenses").select("amount, category");

    if (!session.isPlatformAdmin && session.companyId) {
      budgetQuery = budgetQuery.eq("company_id", session.companyId);
      expQuery = expQuery.eq("company_id", session.companyId);
    }

    const [bRes, expRes] = await Promise.all([budgetQuery, expQuery]);

    const defaultBudgets = [
      { id: "b1", department: "Engineering & IT", fiscal_year: 2026, quarter: "Q3", allocated_budget: 1500000, actual_spend: 1120000 },
      { id: "b2", department: "Marketing & Ads", fiscal_year: 2026, quarter: "Q3", allocated_budget: 800000, actual_spend: 920000 },
      { id: "b3", department: "Operations & Admin", fiscal_year: 2026, quarter: "Q3", allocated_budget: 600000, actual_spend: 480000 },
      { id: "b4", department: "HR & Recruitment", fiscal_year: 2026, quarter: "Q3", allocated_budget: 500000, actual_spend: 420000 },
    ];

    const rawDepts = (bRes.data || []).length > 0 ? bRes.data : defaultBudgets;

    const analysis = (rawDepts || []).map((b) => {
      const allocated = Number(b.allocated_budget || 0);
      const actual = Number(b.actual_spend || 0);
      const variance = allocated - actual; // Positive = Favorable (under budget), Negative = Unfavorable (over budget)
      const variancePct = allocated > 0 ? (variance / allocated) * 100 : 0;
      const isFavorable = variance >= 0;

      return {
        ...b,
        allocated_budget: allocated,
        actual_spend: actual,
        variance_amount: Math.abs(variance),
        variance_percentage: Math.abs(variancePct),
        variance_type: isFavorable ? "Favorable (F)" : "Unfavorable (U)",
        status: isFavorable ? "Under Budget" : "Over Budget Warning",
      };
    });

    return NextResponse.json({
      period: "Q3-2026",
      departments: analysis,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
