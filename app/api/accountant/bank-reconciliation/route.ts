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

    let stmtQuery = supabaseAdmin.from("bank_statement_transactions").select("*").order("transaction_date", { ascending: false });
    if (!session.isPlatformAdmin && companyId) stmtQuery = stmtQuery.eq("company_id", companyId);
    const { data: bankTxs } = await stmtQuery;

    const matchedCount = (bankTxs || []).filter((t) => t.status === "Matched").length;
    const unmatchedCount = (bankTxs || []).filter((t) => t.status === "Unmatched").length;

    return NextResponse.json({
      summary: {
        totalTransactions: (bankTxs || []).length,
        matchedCount,
        unmatchedCount,
        reconciliationRate: (bankTxs || []).length > 0 ? Math.round((matchedCount / (bankTxs || []).length) * 100) : 100,
      },
      transactions: bankTxs || [],
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { action, transactionId, journalId, importLines } = body;

    if (action === "import" && Array.isArray(importLines)) {
      const rowsToInsert = importLines.map((line: any) => ({
        company_id: session.companyId,
        bank_name: line.bank_name || "Commercial Bank",
        account_number: line.account_number || "8001492041",
        transaction_date: line.transaction_date || new Date().toISOString().slice(0, 10),
        description: line.description || "Imported Bank Transaction",
        amount: Number(line.amount || 0),
        reference_no: line.reference_no || null,
        status: "Unmatched",
      }));

      const { data: inserted, error } = await supabaseAdmin.from("bank_statement_transactions").insert(rowsToInsert).select();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      return NextResponse.json({ message: "Bank transactions imported successfully", count: (inserted || []).length });
    }

    if (action === "match" && transactionId) {
      const { data: updated, error } = await supabaseAdmin
        .from("bank_statement_transactions")
        .update({
          status: "Matched",
          matched_journal_id: journalId || null,
          matched_at: new Date().toISOString(),
          matched_by_id: session.sub,
        })
        .eq("id", transactionId)
        .select()
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ message: "Transaction reconciled successfully", transaction: updated });
    }

    return NextResponse.json({ error: "Invalid reconciliation action" }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
