import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { calculateApAging, calculateCashFlowForecast } from "@/lib/ap-engine";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin", "hr_director"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const companyId = session.companyId;

    // 1. Fetch Invoices
    let invQuery = supabaseAdmin.from("vendor_invoices").select("*, vendor:vendors(legal_name, display_name)").order("created_at", { ascending: false });
    if (!session.isPlatformAdmin && companyId) invQuery = invQuery.eq("company_id", companyId);
    const { data: invoices } = await invQuery;

    // 2. Fetch Vendors Count
    let vendorQuery = supabaseAdmin.from("vendors").select("id, status");
    if (!session.isPlatformAdmin && companyId) vendorQuery = vendorQuery.eq("company_id", companyId);
    const { data: vendors } = await vendorQuery;

    // 3. Fetch Company Cash & Expenses
    let expQuery = supabaseAdmin.from("company_expenses").select("amount, entry_type");
    if (!session.isPlatformAdmin && companyId) expQuery = expQuery.eq("company_id", companyId);
    const { data: expenses } = await expQuery;

    let currentCashBalance = 0;
    (expenses || []).forEach((e) => {
      if (e.entry_type === "Income") currentCashBalance += Number(e.amount || 0);
      else currentCashBalance -= Number(e.amount || 0);
    });

    // 4. Fetch Active Users for Payroll & Tax Outflow
    let userQuery = supabaseAdmin.from("users").select("base_salary, epf_eligible").eq("account_status", "active");
    if (!session.isPlatformAdmin && companyId) userQuery = userQuery.eq("company_id", companyId);
    const { data: activeUsers } = await userQuery;

    let upcomingPayroll = 0;
    let statutoryTaxes = 0;
    (activeUsers || []).forEach((u) => {
      const sal = Number(u.base_salary || 0);
      upcomingPayroll += sal;
      if (u.epf_eligible !== false) statutoryTaxes += sal * 0.15; // EPF 12% + ETF 3%
    });

    const todayStr = new Date().toISOString().slice(0, 10);
    const totalPayables = (invoices || []).reduce((acc, inv) => acc + (Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)), 0);
    const overduePayables = (invoices || [])
      .filter((inv) => inv.due_date < todayStr && inv.status !== "Paid" && inv.status !== "Cancelled")
      .reduce((acc, inv) => acc + (Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)), 0);

    const dueToday = (invoices || []).filter((inv) => inv.due_date === todayStr && inv.status !== "Paid").length;
    
    const weekFromNow = new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const dueThisWeek = (invoices || []).filter((inv) => inv.due_date >= todayStr && inv.due_date <= weekFromNow && inv.status !== "Paid").length;

    const monthFromNow = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const dueThisMonth = (invoices || []).filter((inv) => inv.due_date >= todayStr && inv.due_date <= monthFromNow && inv.status !== "Paid").length;

    const pendingApprovalCount = (invoices || []).filter((inv) => inv.status === "Submitted" || inv.status === "Under Review").length;
    const pendingPaymentCount = (invoices || []).filter((inv) => inv.status === "Approved" || inv.status === "Partially Paid").length;
    const paymentScheduledCount = (invoices || []).filter((inv) => inv.status === "Scheduled").length;

    const unmatchedCount = (invoices || []).filter((inv) => inv.matching_status === "MATCH_FAILED" || inv.status === "Mismatch").length;
    const duplicateCount = (invoices || []).filter((inv) => inv.duplicate_flag === true).length;

    const apAging = calculateApAging(invoices || []);

    const cashRequirement = (invoices || [])
      .filter((inv) => (inv.status === "Approved" || inv.status === "Scheduled" || inv.status === "Overdue") && inv.status !== "Paid")
      .reduce((acc, inv) => acc + (Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)), 0);

    const cashForecast = calculateCashFlowForecast(
      Math.max(0, currentCashBalance),
      0, // Expected Receivables from AR
      cashRequirement,
      upcomingPayroll,
      statutoryTaxes
    );

    return NextResponse.json({
      summary: {
        totalPayables,
        dueToday,
        dueThisWeek,
        dueThisMonth,
        overduePayables,
        vendorCount: (vendors || []).length,
        pendingApprovalCount,
        pendingPaymentCount,
        paymentScheduledCount,
        unmatchedCount,
        duplicateCount,
        cashRequirement,
        previousPeriodDiffPercent: 0,
      },
      apAging,
      cashForecast,
      recentInvoices: (invoices || []).slice(0, 5),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
