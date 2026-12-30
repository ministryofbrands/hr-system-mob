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

    // 1. Critical Items
    let expQuery = supabaseAdmin.from("company_expenses").select("*").is("receipt_url", null);
    if (!session.isPlatformAdmin && companyId) expQuery = expQuery.eq("company_id", companyId);
    const { data: missingReceipts } = await expQuery;

    let bankUnmatchedQuery = supabaseAdmin.from("bank_statement_transactions").select("*").eq("status", "Unmatched");
    if (!session.isPlatformAdmin && companyId) bankUnmatchedQuery = bankUnmatchedQuery.eq("company_id", companyId);
    const { data: unmatchedBank } = await bankUnmatchedQuery;

    const criticalItems = [
      ...((missingReceipts || []).map((e) => ({
        id: `crit-rcpt-${e.id}`,
        title: `Expense missing receipt proof: "${e.title}"`,
        subtitle: `LKR ${Number(e.amount).toLocaleString()} · ${e.category}`,
        severity: "CRITICAL",
        link: "/accountant/petty-cash",
      }))),
      ...((unmatchedBank || []).map((b) => ({
        id: `crit-bank-${b.id}`,
        title: `Unmatched bank transaction: ${b.description}`,
        subtitle: `LKR ${Number(b.amount).toLocaleString()} · ${b.bank_name}`,
        severity: "HIGH",
        link: "/accountant/bank-reconciliation",
      }))),
    ];

    // 2. Items Needing Review
    let aiFlaggedQuery = supabaseAdmin.from("company_expenses").select("*").eq("ai_anomaly_flagged", true);
    if (!session.isPlatformAdmin && companyId) aiFlaggedQuery = aiFlaggedQuery.eq("company_id", companyId);
    const { data: aiExpenses } = await aiFlaggedQuery;

    let budgetQuery = supabaseAdmin.from("financial_budgets").select("*");
    if (!session.isPlatformAdmin && companyId) budgetQuery = budgetQuery.eq("company_id", companyId);
    const { data: budgets } = await budgetQuery;

    const reviewItems = [
      ...((aiExpenses || []).map((e) => ({
        id: `rev-ai-${e.id}`,
        title: `AI Flagged Expense: "${e.title}"`,
        subtitle: e.ai_anomaly_reason || `LKR ${Number(e.amount).toLocaleString()} · AI Risk Flag`,
        severity: "WARNING",
        link: "/accountant/petty-cash",
      }))),
      ...((budgets || []).filter((b) => Number(b.spent_amount) / Math.max(1, Number(b.allocated_budget)) > 0.85).map((b) => ({
        id: `rev-budg-${b.id}`,
        title: `Budget Threshold Exceeded: ${b.category}`,
        subtitle: `${Math.round((Number(b.spent_amount) / Number(b.allocated_budget)) * 100)}% of LKR ${Number(b.allocated_budget).toLocaleString()} used`,
        severity: "WARNING",
        link: "/accountant/cfo",
      }))),
    ];

    // 3. Upcoming Deadlines
    const upcomingDeadlines = [
      { id: "up-1", title: "Monthly EPF/ETF Statutory IRD Remittance", subtitle: "Due on 15th of next month", type: "TAX_DEADLINE" },
      { id: "up-2", title: "Corporate Monthly Payroll Cycle Processing", subtitle: "Scheduled for month end", type: "PAYROLL_CYCLE" },
      { id: "up-3", title: "Monthly Accounting Fiscal Period Closing", subtitle: "Pending reconciliation", type: "PERIOD_CLOSE" },
    ];

    // 4. Completed Tasks
    let postedJournalQuery = supabaseAdmin.from("journal_entries").select("id", { count: "exact" }).eq("status", "Posted");
    if (!session.isPlatformAdmin && companyId) postedJournalQuery = postedJournalQuery.eq("company_id", companyId);
    const { count: postedCount } = await postedJournalQuery;

    return NextResponse.json({
      summary: {
        criticalCount: criticalItems.length,
        reviewCount: reviewItems.length,
        upcomingCount: upcomingDeadlines.length,
        completedCount: postedCount || 0,
      },
      criticalItems,
      reviewItems,
      upcomingDeadlines,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
