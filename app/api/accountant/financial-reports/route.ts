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
    const { searchParams } = new URL(req.url);
    const reportType = searchParams.get("type") || "pnl"; // pnl | balance_sheet | trial_balance | ar_ap | petty_cash | payroll_expense
    const companyId = session.companyId;

    const [accountsRes, entriesRes, expensesRes, salesRes, usersRes, invoicesRes] = await Promise.all([
      supabaseAdmin.from("chart_of_accounts").select("*").eq("company_id", companyId),
      supabaseAdmin.from("journal_entries").select("*, lines:journal_entry_lines(*)").eq("company_id", companyId).eq("status", "Posted"),
      supabaseAdmin.from("company_expenses").select("*").eq("company_id", companyId),
      supabaseAdmin.from("sales_deals").select("*").eq("company_id", companyId),
      supabaseAdmin.from("users").select("base_salary, epf_eligible").eq("company_id", companyId).eq("account_status", "active"),
      supabaseAdmin.from("vendor_invoices").select("total_amount, paid_amount, status").eq("company_id", companyId),
    ]);

    const accounts = accountsRes.data || [];
    const entries = entriesRes.data || [];
    const expenses = expensesRes.data || [];
    const sales = salesRes.data || [];
    const users = usersRes.data || [];
    const invoices = invoicesRes.data || [];

    let totalRevenue = 0;
    let totalExpenses = 0;

    for (const s of sales) totalRevenue += Number(s.deal_value || 0);
    for (const e of expenses) {
      if (e.entry_type === "Income") totalRevenue += Number(e.amount || 0);
      else totalExpenses += Number(e.amount || 0);
    }

    let grossPayroll = 0;
    let epfEmployer = 0;
    let etfEmployer = 0;

    for (const u of users) {
      const sal = Number(u.base_salary || 0);
      grossPayroll += sal;
      if (u.epf_eligible !== false) {
        epfEmployer += sal * 0.12;
        etfEmployer += sal * 0.03;
      }
    }

    const netProfit = totalRevenue - (grossPayroll + epfEmployer + etfEmployer + totalExpenses);

    if (reportType === "trial_balance") {
      const trialBalanceRows = accounts.map((acc) => {
        let debitSum = 0;
        let creditSum = 0;
        for (const entry of entries) {
          for (const line of entry.lines || []) {
            if (line.account_id === acc.id) {
              debitSum += Number(line.debit || 0);
              creditSum += Number(line.credit || 0);
            }
          }
        }
        return {
          code: acc.account_code,
          name: acc.account_name,
          type: acc.account_type,
          debit: debitSum,
          credit: creditSum,
        };
      });

      return NextResponse.json({ reportType, rows: trialBalanceRows });
    }

    if (reportType === "balance_sheet") {
      const accountsPayable = invoices
        .filter((inv) => inv.status !== "Paid" && inv.status !== "Cancelled")
        .reduce((acc, inv) => acc + (Number(inv.total_amount || 0) - Number(inv.paid_amount || 0)), 0);

      const cashAndBank = Math.max(0, totalRevenue - totalExpenses - (grossPayroll + epfEmployer + etfEmployer));
      const epfEtfPayable = epfEmployer + etfEmployer;
      const totalAssets = cashAndBank;
      const totalLiabilities = accountsPayable + epfEtfPayable;
      const totalEquity = totalAssets - totalLiabilities;

      return NextResponse.json({
        reportType,
        assets: {
          cashAndBank,
          pettyCashFloat: 0,
          accountsReceivable: 0,
          totalAssets,
        },
        liabilities: {
          accountsPayable,
          epfEtfPayable,
          taxPayable: 0,
          totalLiabilities,
        },
        equity: {
          ownersCapital: Math.max(0, totalEquity - netProfit),
          retainedEarnings: netProfit,
          totalEquity,
        },
      });
    }

    // Default P&L Statement
    return NextResponse.json({
      reportType,
      revenue: totalRevenue,
      payroll_expense: grossPayroll,
      epf_etf_expense: epfEmployer + etfEmployer,
      other_expenses: totalExpenses,
      total_expenses: grossPayroll + epfEmployer + etfEmployer + totalExpenses,
      net_profit: netProfit,
      profit_margin_percentage: totalRevenue > 0 ? Math.round((netProfit / totalRevenue) * 1000) / 10 : 0,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
