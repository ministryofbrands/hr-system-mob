import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const companyId = session.companyId;

    // Fetch subsidiaries
    let subQuery = supabaseAdmin.from("subsidiaries").select("*");
    if (!session.isPlatformAdmin && companyId) {
      subQuery = subQuery.eq("company_id", companyId);
    }
    const { data: rawSubs } = await subQuery;
    const subsidiaries = rawSubs || [];

    // Compute consolidated stats per entity
    const consolidatedList = subsidiaries.map((sub) => {
      const baseRev = Number(sub.total_revenue || 0);
      const basePayroll = Number(sub.total_payroll || 0);
      const baseExpenses = Number(sub.total_expenses || 0);
      const netProfit = baseRev - (basePayroll + baseExpenses);

      return {
        ...sub,
        total_revenue: baseRev,
        total_payroll: basePayroll,
        total_expenses: baseExpenses,
        net_profit: netProfit,
        profit_margin_percentage: baseRev > 0 ? Math.round((netProfit / baseRev) * 100) : 0,
      };
    });

    const groupTotalRevenue = consolidatedList.reduce((a, c) => a + c.total_revenue, 0);
    const groupTotalPayroll = consolidatedList.reduce((a, c) => a + c.total_payroll, 0);
    const groupTotalExpenses = consolidatedList.reduce((a, c) => a + c.total_expenses, 0);
    const groupNetProfit = groupTotalRevenue - (groupTotalPayroll + groupTotalExpenses);

    return NextResponse.json({
      consolidated_summary: {
        entity_count: consolidatedList.length,
        groupTotalRevenue,
        groupTotalPayroll,
        groupTotalExpenses,
        groupNetProfit,
        groupProfitMarginPercentage: groupTotalRevenue > 0 ? Math.round((groupNetProfit / groupTotalRevenue) * 100) : 0,
      },
      subsidiaries: consolidatedList,
    });
  } catch (err: any) {
    console.error("Consolidation API error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
