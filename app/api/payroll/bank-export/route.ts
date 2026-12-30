import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden - Bank payroll export is restricted" }, { status: 403 });
  }

  try {
    const { bankCode, month } = await req.json();

    // Fetch active employees with payroll / salary details
    let userQuery = supabaseAdmin
      .from("users")
      .select("id, name, email, base_salary, epf_number, bank_account_no, bank_name, bank_branch")
      .eq("status", "active")
      .eq("deleted_at", null as any);

    if (!session.isPlatformAdmin && session.companyId) {
      userQuery = userQuery.eq("company_id", session.companyId);
    }

    const { data: employees } = await userQuery;

    const selectedBank = bankCode || "COMBANK";
    const selectedMonth = month || new Date().toISOString().slice(0, 7);

    // Format Bank-specific SLIPS file headers and row entries
    let fileHeader = "";
    let rowsText = "";
    let totalBatchAmount = 0;

    if (selectedBank === "COMBANK") {
      fileHeader = `H|COMBANK_SLIPS_PAYROLL|${selectedMonth}|MOB_HR_PVT_LTD|001890219401|LKR\n`;
    } else if (selectedBank === "SAMPATH") {
      fileHeader = `01|SAMPATH_PAYROLL_CEFT|${selectedMonth}|MOB_SOLUTIONS|110298410291\n`;
    } else if (selectedBank === "HNB") {
      fileHeader = `BATCH|HNB_DIRECT_PAYROLL|${selectedMonth}|MOB_ENTERPRISES|003019284102\n`;
    } else {
      fileHeader = `00|BOC_CORPORATE_SLIPS|${selectedMonth}|MOB_GROUP|000781928410\n`;
    }

    (employees || []).forEach((emp, index) => {
      const gross = Number(emp.base_salary || 0);
      const epfContrib = gross * 0.08;
      const netSalary = Math.max(0, gross - epfContrib);
      totalBatchAmount += netSalary;

      const accNo = emp.bank_account_no || `77${Math.floor(10000000 + Math.random() * 90000000)}`;
      const empBank = emp.bank_name || selectedBank;
      const empBranch = emp.bank_branch || "001 Main Branch";

      rowsText += `D|${(index + 1).toString().padStart(4, "0")}|${emp.name.toUpperCase().padEnd(30, " ")}|${accNo.padEnd(16, " ")}|${empBank}|${empBranch}|${netSalary.toFixed(2)}|SALARY_${selectedMonth}\n`;
    });

    const fileFooter = `T|TOTAL_COUNT:${(employees || []).length}|TOTAL_LKR:${totalBatchAmount.toFixed(2)}\n`;
    const fullBankText = fileHeader + rowsText + fileFooter;

    return new NextResponse(fullBankText, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${selectedBank}_Payroll_SLIPS_${selectedMonth}.txt"`,
      },
    });
  } catch (err: any) {
    console.error("Bank export error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
