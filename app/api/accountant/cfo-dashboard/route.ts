import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin", "hr_director"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const companyId = session.companyId;

    // 1. Users & Headcount Metrics
    let userQuery = supabaseAdmin.from("users").select("id, department, base_salary, epf_eligible").eq("account_status", "active");
    if (!session.isPlatformAdmin && companyId) userQuery = userQuery.eq("company_id", companyId);
    const { data: users } = await userQuery;

    const headcount = (users || []).length;
    const totalGrossPayroll = (users || []).reduce((acc, u) => acc + Number(u.base_salary || 0), 0);
    const totalEpfEmployer = (users || []).reduce((acc, u) => acc + (u.epf_eligible !== false ? Number(u.base_salary || 0) * 0.12 : 0), 0);
    const totalEtfEmployer = (users || []).reduce((acc, u) => acc + (u.epf_eligible !== false ? Number(u.base_salary || 0) * 0.03 : 0), 0);
    const totalEmployerWorkforceCost = totalGrossPayroll + totalEpfEmployer + totalEtfEmployer;
    const costPerEmployee = headcount > 0 ? Math.round(totalEmployerWorkforceCost / headcount) : 0;

    // Departmental Cost Breakdown
    const deptCostMap: Record<string, number> = {};
    (users || []).forEach((u) => {
      const dept = u.department || "General";
      deptCostMap[dept] = (deptCostMap[dept] || 0) + Number(u.base_salary || 0) * 1.15;
    });

    // 2. Expenses & Revenue Calculations
    let expQuery = supabaseAdmin.from("company_expenses").select("amount, category, entry_type");
    if (!session.isPlatformAdmin && companyId) expQuery = expQuery.eq("company_id", companyId);
    const { data: expenses } = await expQuery;

    let totalRevenue = 0;
    let totalOperatingExpenses = 0;

    (expenses || []).forEach((e) => {
      if (e.entry_type === "Income") totalRevenue += Number(e.amount || 0);
      else totalOperatingExpenses += Number(e.amount || 0);
    });

    // Also include sales deals if present
    let salesQuery = supabaseAdmin.from("sales_deals").select("deal_value");
    if (!session.isPlatformAdmin && companyId) salesQuery = salesQuery.eq("company_id", companyId);
    const { data: sales } = await salesQuery;
    (sales || []).forEach((s) => {
      totalRevenue += Number(s.deal_value || 0);
    });

    const grossProfit = totalRevenue - totalGrossPayroll;
    const netProfit = grossProfit - (totalOperatingExpenses + totalEpfEmployer + totalEtfEmployer);
    const netMarginPercentage = totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 100) : 0;
    const payrollRatioPercentage = totalRevenue > 0 ? Math.round((totalEmployerWorkforceCost / totalRevenue) * 100) : 0;

    // 3. Fetch Invoices for AP Unpaid Balance
    let invQuery = supabaseAdmin.from("vendor_invoices").select("total_amount, paid_amount, status");
    if (!session.isPlatformAdmin && companyId) invQuery = invQuery.eq("company_id", companyId);
    const { data: invoices } = await invQuery;

    const payablesOwed = (invoices || [])
      .filter((inv) => inv.status !== "Paid" && inv.status !== "Cancelled")
      .reduce((acc, inv) => acc + (Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)), 0);

    const bankBalance = Math.max(0, totalRevenue - totalOperatingExpenses - totalEmployerWorkforceCost);

    return NextResponse.json({
      profitability: {
        totalRevenue,
        grossProfit,
        netProfit,
        netMarginPercentage,
        totalOperatingExpenses,
        payrollRatioPercentage,
      },
      workforceCost: {
        headcount,
        totalGrossPayroll,
        totalEpfEmployer,
        totalEtfEmployer,
        totalEmployerWorkforceCost,
        costPerEmployee,
        departmentalBreakdown: Object.entries(deptCostMap).map(([dept, cost]) => ({ department: dept, totalCost: cost })),
      },
      cashflow: {
        cashBalance: 0,
        bankBalance,
        receivablesOwed: 0,
        payablesOwed,
        monthlyInflowForecast: totalRevenue,
        monthlyOutflowForecast: totalOperatingExpenses + totalEmployerWorkforceCost,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
