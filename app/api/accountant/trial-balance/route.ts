import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    let coaQuery = supabaseAdmin.from("chart_of_accounts").select("*");
    let lockQuery = supabaseAdmin.from("financial_period_locks").select("*").eq("period_key", "2026-07");

    if (!session.isPlatformAdmin && session.companyId) {
      coaQuery = coaQuery.eq("company_id", session.companyId);
      lockQuery = lockQuery.eq("company_id", session.companyId);
    }

    const [coaRes, lockRes] = await Promise.all([coaQuery, lockQuery]);

    const accounts = coaRes.data || [];
    let totalDebit = 0;
    let totalCredit = 0;

    const trialBalanceLines = accounts.map((acc) => {
      const bal = Number(acc.current_balance || 0);
      const isDebit = ["Asset", "Operating Expense", "Payroll Expense", "Bank Account", "Cash Account", "Petty Cash"].includes(acc.account_type);
      const debit = isDebit ? bal : 0;
      const credit = !isDebit ? bal : 0;
      totalDebit += debit;
      totalCredit += credit;

      return {
        id: acc.id,
        code: acc.account_code,
        name: acc.account_name,
        type: acc.account_type,
        debit,
        credit,
      };
    });

    const isPeriodLocked = (lockRes.data && lockRes.data.length > 0) ? lockRes.data[0].is_locked : true;

    return NextResponse.json({
      period: "2026-07 (July Close)",
      is_locked: isPeriodLocked,
      total_debit: totalDebit,
      total_credit: totalCredit,
      is_balanced: Math.abs(totalDebit - totalCredit) < 1,
      lines: trialBalanceLines,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
