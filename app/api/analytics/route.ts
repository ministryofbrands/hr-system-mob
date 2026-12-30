import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

const MONTH_ORDER: Record<string, number> = {
  January: 1, February: 2, March: 3, April: 4, May: 5, June: 6,
  July: 7, August: 8, September: 9, October: 10, November: 11, December: 12,
};

// Real, DB-computed org-wide analytics for HR/Admin — backed by SQL and live payslip queries
export async function GET() {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!session!.companyId) {
    const { data: companies } = await supabaseAdmin.from("companies").select("*");
    const { count: totalUsers } = await supabaseAdmin.from("users").select("id", { count: "exact", head: true });
    return NextResponse.json({
      headcountByDept: [],
      leaveByStatus: [],
      leaveByType: [],
      payrollByMonth: [],
      attendanceToday: [],
      expiringDocuments: [],
      totalUsers: totalUsers ?? 0,
      upcomingBirthdays: [],
      headcountGrowth: [],
      recruitmentSummary: { open_postings: 0, active_candidates: 0, avg_salary_min: null, avg_salary_max: null },
      recruitmentFunnel: [],
      totalCompanies: (companies || []).length,
    });
  }
  const companyId = session!.companyId;

  const [
    headcountByDept,
    leaveByStatus,
    leaveByType,
    attendanceToday,
    expiringDocs,
    totalUsers,
    upcomingBirthdays,
    headcountGrowth,
    recruitmentSummary,
    recruitmentFunnel,
    payslipRows,
  ] = await Promise.all([
    supabaseAdmin.rpc("headcount_by_department", { p_company_id: companyId }),
    supabaseAdmin.rpc("leave_by_status", { p_company_id: companyId }),
    supabaseAdmin.rpc("leave_by_type", { p_company_id: companyId }),
    supabaseAdmin.rpc("attendance_today", { p_company_id: companyId }),
    supabaseAdmin.rpc("documents_expiring_soon", { p_company_id: companyId }),
    supabaseAdmin.from("users").select("id", { count: "exact", head: true }).eq("account_status", "active").eq("company_id", companyId),
    supabaseAdmin.rpc("upcoming_birthdays", { days_ahead: 30, p_company_id: companyId }),
    supabaseAdmin.rpc("headcount_growth", { p_company_id: companyId }),
    supabaseAdmin.rpc("recruitment_summary", { p_company_id: companyId }),
    supabaseAdmin.rpc("recruitment_funnel", { p_company_id: companyId }),
    supabaseAdmin.from("payslips").select("id, month, year, net, status, approval_status").eq("company_id", companyId),
  ]);

  // Compute real finalized payroll totals by month/year
  const payrollMap: Record<string, { month: string; year: number; total_net: number; count: number; is_finalized: boolean; status: string }> = {};

  if (payslipRows.data) {
    for (const p of payslipRows.data) {
      const key = `${p.month} ${p.year}`;
      if (!payrollMap[key]) {
        payrollMap[key] = {
          month: p.month,
          year: p.year,
          total_net: 0,
          count: 0,
          is_finalized: false,
          status: "Pending Finalization",
        };
      }
      payrollMap[key].count += 1;

      // Only count net pay if the payslip is finalized or marked Paid
      const isFin = p.approval_status === "finalized" || p.status === "Paid";
      if (isFin) {
        payrollMap[key].total_net += Number(p.net || 0);
        payrollMap[key].is_finalized = true;
        payrollMap[key].status = "Finalized";
      }
    }
  }

  const payrollByMonth = Object.values(payrollMap).sort((a, b) => {
    if (a.year !== b.year) return b.year - a.year;
    return (MONTH_ORDER[b.month] || 0) - (MONTH_ORDER[a.month] || 0);
  });

  return NextResponse.json({
    headcountByDept: headcountByDept.data ?? [],
    leaveByStatus: leaveByStatus.data ?? [],
    leaveByType: leaveByType.data ?? [],
    payrollByMonth,
    attendanceToday: attendanceToday.data ?? [],
    expiringDocuments: expiringDocs.data ?? [],
    totalUsers: totalUsers.count ?? 0,
    upcomingBirthdays: upcomingBirthdays.data ?? [],
    headcountGrowth: headcountGrowth.data ?? [],
    recruitmentSummary: recruitmentSummary.data?.[0] ?? { open_postings: 0, active_candidates: 0, avg_salary_min: null, avg_salary_max: null },
    recruitmentFunnel: recruitmentFunnel.data ?? [],
  });
}
