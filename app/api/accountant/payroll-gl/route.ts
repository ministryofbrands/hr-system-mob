import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["accountant", "super_admin"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Only Senior Accountant or System Admin can generate Payroll GL Journals" }, { status: 403 });
  }

  try {
    const { month, year } = await req.json().catch(() => ({}));

    // Fetch Chart of Accounts for company
    const { data: accounts } = await supabaseAdmin
      .from("chart_of_accounts")
      .select("id, account_code, account_name")
      .eq("company_id", session.companyId);

    const getAccountId = (code: string) => accounts?.find((a) => a.account_code === code)?.id || null;

    const salExpId = getAccountId("5000");
    const epfExpId = getAccountId("5020");
    const etfExpId = getAccountId("5030");
    const netPayableId = getAccountId("2100");
    const epfPayableId = getAccountId("2110");
    const etfPayableId = getAccountId("2120");
    const taxPayableId = getAccountId("2130");

    // Fetch payroll summary for company
    const { data: payslips } = await supabaseAdmin
      .from("payslips")
      .select("*")
      .eq("company_id", session.companyId);

    let grossSalary = 0;
    let netSalary = 0;
    let epfEmployee = 0;
    let epfEmployer = 0;
    let etfEmployer = 0;
    let apitTax = 0;

    for (const p of payslips || []) {
      grossSalary += Number(p.base_salary || 0) + Number(p.allowances || 0) + Number(p.overtime || 0) + Number(p.bonus || 0);
      netSalary += Number(p.net_salary || 0);
      epfEmployee += Number(p.epf_employee || 0);
      epfEmployer += Number(p.epf_employer || 0);
      etfEmployer += Number(p.etf_employer || 0);
      apitTax += Number(p.apit_tax || 0);
    }

    grossSalary = Math.round(grossSalary * 100) / 100;
    netSalary = Math.round(netSalary * 100) / 100;
    epfEmployee = Math.round(epfEmployee * 100) / 100;
    epfEmployer = Math.round(epfEmployer * 100) / 100;
    etfEmployer = Math.round(etfEmployer * 100) / 100;
    apitTax = Math.round(apitTax * 100) / 100;

    const totalEpfLiab = Math.round((epfEmployee + epfEmployer) * 100) / 100;
    const totalDebit = Math.round((grossSalary + epfEmployer + etfEmployer) * 100) / 100;
    const totalCredit = Math.round((netSalary + totalEpfLiab + etfEmployer + apitTax) * 100) / 100;

    const entryNumber = `PAYROLL-GL-${year || new Date().getFullYear()}-${month || "CURR"}`;

    const { data: journalEntry, error: jErr } = await supabaseAdmin
      .from("journal_entries")
      .insert({
        company_id: session.companyId,
        entry_number: entryNumber,
        entry_date: new Date().toISOString().slice(0, 10),
        reference: `Payroll Sync ${month || ""} ${year || ""}`,
        description: `Automated double-entry payroll accounting journal for ${payslips?.length || 0} employees`,
        status: "Posted",
        total_debit: totalDebit,
        total_credit: totalCredit,
        created_by: session.sub,
        posted_by: session.sub,
        posted_at: new Date().toISOString(),
      })
      .select("*")
      .single();

    if (jErr || !journalEntry) {
      return NextResponse.json({ error: jErr?.message || "Could not generate payroll GL journal" }, { status: 500 });
    }

    const lines = [
      { journal_entry_id: journalEntry.id, account_id: salExpId, debit: grossSalary, credit: 0, description: "Gross Salaries & Allowances Expense" },
      { journal_entry_id: journalEntry.id, account_id: epfExpId, debit: epfEmployer, credit: 0, description: "Employer EPF Contribution Expense (12%)" },
      { journal_entry_id: journalEntry.id, account_id: etfExpId, debit: etfEmployer, credit: 0, description: "Employer ETF Contribution Expense (3%)" },
      { journal_entry_id: journalEntry.id, account_id: netPayableId, debit: 0, credit: netSalary, description: "Net Salary Payable to Employees" },
      { journal_entry_id: journalEntry.id, account_id: epfPayableId, debit: 0, credit: totalEpfLiab, description: "Total EPF Payable (12% Employer + 8% Employee)" },
      { journal_entry_id: journalEntry.id, account_id: etfPayableId, debit: 0, credit: etfEmployer, description: "ETF Board Payable (3% Employer)" },
    ];

    if (apitTax > 0) {
      lines.push({ journal_entry_id: journalEntry.id, account_id: taxPayableId, debit: 0, credit: apitTax, description: "APIT Income Tax Withheld Payable" });
    }

    await supabaseAdmin.from("journal_entry_lines").insert(lines);

    return NextResponse.json({
      success: true,
      message: `Payroll double-entry GL journal posted! Total Debit: LKR ${totalDebit.toLocaleString()}, Total Credit: LKR ${totalCredit.toLocaleString()}`,
      journalEntry,
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
