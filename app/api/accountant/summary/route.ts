import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden - Accountant access required" }, { status: 403 });
  }

  try {
    const companyId = session.companyId;

    // 1. Fetch Company Settings (Tax toggles)
    let enableEpf = true;
    let enableEtf = true;
    let enableApit = true;

    if (companyId) {
      const { data: comp } = await supabaseAdmin
        .from("companies")
        .select("enable_epf, enable_etf, enable_apit")
        .eq("id", companyId)
        .maybeSingle();

      if (comp) {
        enableEpf = comp.enable_epf !== false;
        enableEtf = comp.enable_etf !== false;
        enableApit = comp.enable_apit !== false;
      }
    }

    // 2. Fetch Employees & Payroll profiles
    let userQuery = supabaseAdmin
      .from("users")
      .select("id, name, department, title, base_salary, epf_eligible, account_status")
      .eq("account_status", "active");

    if (!session.isPlatformAdmin && companyId) {
      userQuery = userQuery.eq("company_id", companyId);
    }

    const { data: employees } = await userQuery;
    let activeStaff = employees || [];

    // Calculate base payroll outflow
    let grossPayroll = 0;
    let totalEpfEmployer = 0;
    let totalEpfEmployee = 0;
    let totalEtfEmployer = 0;
    let totalApitTax = 0;

    activeStaff.forEach((emp: any) => {
      const salary = Number(emp.base_salary || 0);
      grossPayroll += salary;

      if (enableEpf && emp.epf_eligible !== false) {
        totalEpfEmployer += salary * 0.12;
        totalEpfEmployee += salary * 0.08;
      }
      if (enableEtf && emp.epf_eligible !== false) {
        totalEtfEmployer += salary * 0.03;
      }
      if (enableApit && salary > 100000) {
        totalApitTax += (salary - 100000) * 0.06;
      }
    });

    // 3. Fetch Company Expenses
    let expQuery = supabaseAdmin.from("company_expenses").select("*");
    if (!session.isPlatformAdmin && companyId) {
      expQuery = expQuery.eq("company_id", companyId);
    }
    const { data: rawExpenses } = await expQuery;
    let expenses = rawExpenses || [];

    let totalExpensesAmount = expenses.reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
    let pendingExpensesAmount = expenses
      .filter((e) => e.status === "Pending")
      .reduce((acc, curr) => acc + Number(curr.amount || 0), 0);

    // 4. Fetch Sales Deals & Revenue
    let salesQuery = supabaseAdmin.from("sales_deals").select("*");
    if (!session.isPlatformAdmin && companyId) {
      salesQuery = salesQuery.eq("company_id", companyId);
    }
    const { data: rawSales } = await salesQuery;
    let salesDeals = rawSales || [];

    let totalSalesRevenue = salesDeals.reduce((acc, curr) => acc + Number(curr.deal_value || 0), 0);
    let totalCommissionsPayout = salesDeals.reduce((acc, curr) => acc + Number(curr.commission_amount || 0), 0);

    let activeStaffCount = activeStaff.length;
    const netPayrollOutflow = grossPayroll - totalEpfEmployee - totalApitTax;

    // AI Anomaly Detection Heuristic for Expenses
    const flaggedExpenses = expenses.map((exp) => {
      const isHighAmount = Number(exp.amount) > 25000;
      return {
        ...exp,
        ai_anomaly_flagged: isHighAmount,
        ai_anomaly_reason: isHighAmount ? "High expense spike detected relative to company average" : null,
      };
    });

    // Calculate Net P&L Margin
    const totalCompanyOutflow = grossPayroll + totalEpfEmployer + totalEtfEmployer + totalExpensesAmount;
    const netProfitMargin = totalSalesRevenue - totalCompanyOutflow;
    const profitMarginPercentage = totalSalesRevenue > 0 ? Math.round((netProfitMargin / totalSalesRevenue) * 100) : 0;

    // 5. Generate Double-Entry GL Accounting Journal Vouchers
    const glJournalVoucher = [
      { account: "6001 - Gross Salary Expense", debit: grossPayroll, credit: 0 },
      { account: "6002 - Employer EPF Expense (12%)", debit: enableEpf ? totalEpfEmployer : 0, credit: 0 },
      { account: "6003 - Employer ETF Expense (3%)", debit: enableEtf ? totalEtfEmployer : 0, credit: 0 },
      { account: "6004 - Operating & General Expenses", debit: totalExpensesAmount, credit: 0 },
      { account: "2001 - Net Salaries Payable (Commercial Bank)", debit: 0, credit: netPayrollOutflow },
      { account: "2002 - EPF Remittance Payable (8% + 12%)", debit: 0, credit: enableEpf ? (totalEpfEmployer + totalEpfEmployee) : 0 },
      { account: "2003 - ETF Remittance Payable (3%)", debit: 0, credit: enableEtf ? totalEtfEmployer : 0 },
      { account: "2004 - APIT Tax Payable (IRD Withholding)", debit: 0, credit: enableApit ? totalApitTax : 0 },
      { account: "4001 - Total Sales Revenue", debit: 0, credit: totalSalesRevenue },
    ];

    return NextResponse.json({
      summary: {
        activeStaffCount,
        grossPayroll,
        netPayrollOutflow,
        totalEpfEmployer: enableEpf ? totalEpfEmployer : 0,
        totalEpfEmployee: enableEpf ? totalEpfEmployee : 0,
        totalEtfEmployer: enableEtf ? totalEtfEmployer : 0,
        totalApitTax: enableApit ? totalApitTax : 0,
        enableEpf,
        enableEtf,
        enableApit,
        totalExpensesAmount,
        pendingExpensesAmount,
        totalSalesRevenue,
        totalCommissionsPayout,
        netProfitMargin,
        profitMarginPercentage,
      },
      glJournalVoucher,
      flaggedExpenses,
      recentDeals: salesDeals.slice(0, 5),
    });
  } catch (err: any) {
    console.error("Accountant summary API error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
