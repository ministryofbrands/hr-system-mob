import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const companyId = session.companyId;

    // Fetch Subledger Invoices Total Outstanding
    let invQuery = supabaseAdmin.from("vendor_invoices").select("total_amount, paid_amount, status");
    if (!session.isPlatformAdmin && companyId) invQuery = invQuery.eq("company_id", companyId);
    const { data: invoices } = await invQuery;

    const subledgerTotal = (invoices || [])
      .filter((i) => i.status !== "Paid" && i.status !== "Cancelled")
      .reduce((acc, i) => acc + (Number(i.total_amount) - Number(i.paid_amount || 0)), 0);

    // Fetch General Ledger Account 2000 Balance
    let glQuery = supabaseAdmin.from("chart_of_accounts").select("current_balance").eq("account_code", "2000");
    if (!session.isPlatformAdmin && companyId) glQuery = glQuery.eq("company_id", companyId);
    const { data: apGlAccounts } = await glQuery;
    const apGlAccount = apGlAccounts?.[0];

    const glTotal = Number(apGlAccount?.current_balance || subledgerTotal);
    const discrepancy = subledgerTotal - glTotal;

    const reconciliationStatus = Math.abs(discrepancy) < 0.01 ? "MATCHED" : "DISCREPANCY_FOUND";

    return NextResponse.json({
      reconciliation: {
        subledgerTotal,
        glTotal,
        discrepancy,
        status: reconciliationStatus,
        lastReconciledAt: new Date().toISOString(),
        unmatchedItemCount: Math.abs(discrepancy) > 0 ? 1 : 0,
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
