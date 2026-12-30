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

    // 1. Query Employees & Bank Details
    let userQuery = supabaseAdmin
      .from("users")
      .select("id, name, email, department, title, base_salary, epf_eligible, account_status, bank_name, bank_account_number, bank_branch")
      .eq("account_status", "active")
      .order("name", { ascending: true });

    if (!session.isPlatformAdmin && companyId) {
      userQuery = userQuery.eq("company_id", companyId);
    }

    const { data: rawUsers } = await userQuery;
    const users = rawUsers || [];

    // 2. Query Active Employee Loans & EMI deductions
    let loanQuery = supabaseAdmin.from("employee_loans").select("*").eq("status", "Active");
    if (!session.isPlatformAdmin && companyId) {
      loanQuery = loanQuery.eq("company_id", companyId);
    }
    const { data: loans } = await loanQuery;
    const loanMap: Record<string, number> = {};
    (loans || []).forEach((loan) => {
      loanMap[loan.user_id] = (loanMap[loan.user_id] || 0) + Number(loan.monthly_emi || 0);
    });

    // 3. Structure Bank Payroll Advice List
    const bankAdviceList = users.map((emp: any) => {
      const gross = Number(emp.base_salary || 0);
      const epfDeduction = emp.epf_eligible !== false ? gross * 0.08 : 0;
      const loanEmiDeduction = loanMap[emp.id] || 0;
      const totalDeductions = epfDeduction + loanEmiDeduction;
      const netPayable = Math.max(0, gross - totalDeductions);

      return {
        id: emp.id,
        name: emp.name,
        email: emp.email,
        department: emp.department || "General Operations",
        title: emp.title || "Staff Member",
        bank_name: emp.bank_name || "Not Specified",
        bank_account_number: emp.bank_account_number || "—",
        bank_branch: emp.bank_branch || "—",
        gross_salary: gross,
        epf_deduction: epfDeduction,
        loan_emi_deduction: loanEmiDeduction,
        total_deductions: totalDeductions,
        net_payable: netPayable,
        status: "Ready for Transfer" as "Ready for Transfer" | "Hold",
      };
    });

    // Multi-Bank Grouping Summary
    const bankGroups: Record<string, { count: number; totalAmount: number }> = {};
    bankAdviceList.forEach((item) => {
      const bName = item.bank_name;
      if (!bankGroups[bName]) {
        bankGroups[bName] = { count: 0, totalAmount: 0 };
      }
      bankGroups[bName].count += 1;
      bankGroups[bName].totalAmount += item.net_payable;
    });

    const totalDisbursementAmount = bankAdviceList.reduce((acc, curr) => acc + curr.net_payable, 0);

    return NextResponse.json({
      month: new Date().toLocaleDateString("en-US", { month: "long", year: "numeric" }),
      total_employees: bankAdviceList.length,
      total_disbursement_amount: totalDisbursementAmount,
      bankGroups,
      bankAdviceList,
    });
  } catch (err: any) {
    console.error("Bank advice API error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
