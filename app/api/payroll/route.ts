import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseForToken, supabaseAdmin } from "@/lib/supabase";
import { canFinalizePayroll } from "@/lib/permissions";
import { notifyRoles } from "@/lib/notify";
import { computeAPIT, getSalaryModifierPercentages } from "@/lib/payroll-tax";

// GET /api/payroll — own payslips. GET /api/payroll?scope=all — every
// employee's current-cycle payslips, for HR Admin/HR Director/Super Admin.
export async function GET(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const scope = new URL(req.url).searchParams.get("scope");
  if (scope === "all") {
    if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    // payslips has no company_id of its own (see MULTI_TENANT_GUIDE.md) —
    // scope via an inner-join filter on the owning employee's company_id,
    // since this route uses supabaseAdmin and bypasses RLS entirely.
    if (!session.companyId) {
      return NextResponse.json({ error: "Platform admins don't have a company payroll view" }, { status: 400 });
    }
    const { data: payslips, error } = await supabaseAdmin
      .from("payslips")
      .select("*, employee:users!user_id!inner(name, department, company_id)")
      .eq("employee.company_id", session.companyId)
      .order("year", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500);
    if (error) return NextResponse.json({ error: "Could not load payroll" }, { status: 500 });
    return NextResponse.json({ payslips });
  }

  const db = supabaseForToken(session.token);
  const { data: payslips, error } = await db
    .from("payslips")
    .select("*")
    .eq("user_id", session.sub)
    .order("year", { ascending: false })
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: "Could not load payslips" }, { status: 500 });
  return NextResponse.json({ payslips });
}

// POST /api/payroll — HR Admin (or above) processes payroll for a given
// cycle: regenerates the auto-synced payslip for every active employee
// with a base_salary set. Defaults to the current calendar month, but HR
// can pass { month, year } to run (or re-run) payroll for ANY month —
// e.g. to catch up a missed cycle, run it early, or fix a past one before
// it's finalized. Rows land in "draft" approval status — they are NOT
// visible to the employee and NOT paid until an HR Director or Super
// Admin finalizes them (PATCH below). Employees without a base_salary are
// skipped and reported so HR can go fill it in.
//
// Approved leave that exceeds an employee's balance is unpaid — any
// unpaid_days on a leave request whose date range overlaps the target
// month is deducted here at basic ÷ 30 per day (a flat 30-day month, the
// common "calendar day" payroll convention — adjust WORKING_DAYS_PER_MONTH
// below if your organization uses a different divisor, e.g. 26 for a
// 6-day week).
const WORKING_DAYS_PER_MONTH = 30;
const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export async function POST(req: Request) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  // Without this, running payroll would previously sync payslips for
  // EVERY company's employees in one call — see MULTI_TENANT_GUIDE.md.
  if (!session!.companyId) {
    return NextResponse.json({ error: "Platform admins can't run payroll — that's per-company" }, { status: 400 });
  }

  const body = await req.json().catch(() => ({}));
  let month: string = body?.month;
  let year: number = Number(body?.year);
  let monthIndex: number;

  if (month && MONTH_NAMES.includes(month) && Number.isInteger(year) && year >= 2000 && year <= 2100) {
    monthIndex = MONTH_NAMES.indexOf(month);
  } else {
    const now = new Date();
    monthIndex = now.getMonth();
    year = now.getFullYear();
    month = MONTH_NAMES[monthIndex];
  }

  // Automatically sweep unapproved leave requests (Pending or Rejected) where employees did NOT check in,
  // marking them as "Absent" in attendance so that daily salary deductions apply automatically.
  const { sweepUnapprovedLeaveAbsences } = await import("@/lib/unapproved-leave-absent-sweeper");
  await sweepUnapprovedLeaveAbsences(session!.companyId);

  const { data: employees, error } = await supabaseAdmin
    .from("users")
    .select("id, name, base_salary, education_qualification")
    .eq("company_id", session!.companyId)
    .eq("account_status", "active")
    .is("deleted_at", null);
  if (error) return NextResponse.json({ error: "Could not load employees" }, { status: 500 });

  const monthStart = new Date(year, monthIndex, 1).toISOString().slice(0, 10);
  const monthEnd = new Date(year, monthIndex + 1, 0).toISOString().slice(0, 10);

  // Approved leave overlapping this month, with an unpaid overage.
  const { data: unpaidLeave } = await supabaseAdmin
    .from("leave_requests")
    .select("user_id, unpaid_days")
    .eq("status", "Approved")
    .gt("unpaid_days", 0)
    .lte("from_date", monthEnd)
    .gte("to_date", monthStart);
  const unpaidByUser = new Map<string, number>();
  for (const row of unpaidLeave || []) {
    unpaidByUser.set(row.user_id, (unpaidByUser.get(row.user_id) || 0) + Number(row.unpaid_days));
  }

  // Fetch company payroll settings (monthly free leaves, perfect attendance bonus amount)
  const { data: payrollSettings } = session!.companyId
    ? await supabaseAdmin.from("payroll_settings").select("*").eq("company_id", session!.companyId).maybeSingle()
    : { data: null };

  const monthlyFreeLeaves = Number(payrollSettings?.monthly_free_leaves ?? 4);
  const perfectAttendanceBonusAmt = Number(payrollSettings?.perfect_attendance_bonus_amount ?? 5000);

  // Fetch approved salary advances / loan repayments for this month
  const { data: salaryAdvances } = await supabaseAdmin
    .from("salary_advances")
    .select("user_id, amount")
    .eq("company_id", session!.companyId)
    .eq("status", "Approved")
    .gte("created_at", monthStart)
    .lte("created_at", monthEnd + "T23:59:59Z");

  const advancesByUser = new Map<string, number>();
  for (const adv of salaryAdvances || []) {
    advancesByUser.set(adv.user_id, (advancesByUser.get(adv.user_id) || 0) + Number(adv.amount || 0));
  }

  // Fetch pending shortage & damage expenses for this cycle
  const { data: shortageExpenses } = await supabaseAdmin
    .from("shortage_expenses")
    .select("user_id, amount")
    .eq("company_id", session!.companyId)
    .eq("status", "Pending")
    .lte("incident_date", monthEnd);

  const shortagesByUser = new Map<string, number>();
  for (const se of shortageExpenses || []) {
    shortagesByUser.set(se.user_id, (shortagesByUser.get(se.user_id) || 0) + Number(se.amount || 0));
  }

  // Fetch approved sales deals & calculate employee commissions and target bonuses
  const { data: salesDeals } = await supabaseAdmin
    .from("sales_deals")
    .select("sales_rep_id, deal_value, commission_amount, deal_date, status")
    .eq("company_id", session!.companyId)
    .gte("deal_date", monthStart)
    .lte("deal_date", monthEnd)
    .in("status", ["Approved", "Paid in Payroll"]);

  const salesCommissionByUser = new Map<string, { totalRevenue: number; totalCommission: number }>();
  for (const deal of salesDeals || []) {
    const existingSales = salesCommissionByUser.get(deal.sales_rep_id) || { totalRevenue: 0, totalCommission: 0 };
    salesCommissionByUser.set(deal.sales_rep_id, {
      totalRevenue: existingSales.totalRevenue + Number(deal.deal_value || 0),
      totalCommission: existingSales.totalCommission + Number(deal.commission_amount || 0),
    });
  }

  // Re-running sync (e.g. after a late employee update) must not clobber
  // any commission/allowance/bonus/overtime HR already keyed in for this cycle —
  // carry those forward instead of resetting them to 0.
  const { data: existingPayslips } = await supabaseAdmin
    .from("payslips")
    .select("user_id, allowances, commission, bonus, perfect_attendance_bonus, overtime, advance_deduction, short_deduction")
    .eq("month", month)
    .eq("year", year)
    .eq("source", "auto_sync");
  const existingByUser = new Map<string, { allowances: number; commission: number; bonus: number; perfect_attendance_bonus: number; overtime: number; advance_deduction: number; short_deduction: number }>();
  for (const row of existingPayslips || []) {
    existingByUser.set(row.user_id, {
      allowances: Number(row.allowances) || 0,
      commission: Number(row.commission) || 0,
      bonus: Number(row.bonus) || 0,
      perfect_attendance_bonus: Number(row.perfect_attendance_bonus) || 0,
      overtime: Number(row.overtime) || 0,
      advance_deduction: Number(row.advance_deduction) || 0,
      short_deduction: Number(row.short_deduction) || 0,
    });
  }

  const synced: string[] = [];
  const skipped: string[] = [];

  // Fetch attendance records (Half Day, Absent) in this month
  const { data: attendanceRecords } = await supabaseAdmin
    .from("attendance")
    .select("user_id, status")
    .gte("date", monthStart)
    .lte("date", monthEnd)
    .in("status", ["Half Day", "Half Day (WFH)", "Absent"]);

  const attendanceByUser = new Map<string, { halfDays: number; absents: number }>();
  for (const row of attendanceRecords || []) {
    const prev = attendanceByUser.get(row.user_id) || { halfDays: 0, absents: 0 };
    if (row.status === "Half Day" || row.status === "Half Day (WFH)") {
      prev.halfDays += 1;
    } else if (row.status === "Absent") {
      prev.absents += 1;
    }
    attendanceByUser.set(row.user_id, prev);
  }

  // Fetch custom deduction tracking overrides for this month/year
  const { data: customTracking } = await supabaseAdmin
    .from("leave_deduction_tracking")
    .select("user_id, deduction_amount, customized_by")
    .eq("company_id", session!.companyId)
    .eq("month", month)
    .eq("year", year);

  const customDeductionByUser = new Map<string, number>();
  for (const track of customTracking || []) {
    if (track.customized_by != null) {
      customDeductionByUser.set(track.user_id, Number(track.deduction_amount) || 0);
    }
  }

  // Fetch deduction settings for leave & attendance
  const { data: deductionSettings } = await supabaseAdmin
    .from("leave_deduction_settings")
    .select("*")
    .eq("company_id", session!.companyId)
    .eq("is_active", true);

  const deductionMap = new Map<string, { type: string; value: number }>();
  for (const setting of deductionSettings || []) {
    deductionMap.set(setting.leave_type.toLowerCase(), {
      type: setting.deduction_type,
      value: Number(setting.deduction_value),
    });
  }

  for (const emp of employees || []) {
    if (emp.base_salary != null) {
      const basic = Number(emp.base_salary);
      const dailyRate = Math.round((basic / WORKING_DAYS_PER_MONTH) * 100) / 100;
      const unpaidDays = unpaidByUser.get(emp.id) || 0;
      const { halfDays: attHalfDays, absents: attAbsents } = attendanceByUser.get(emp.id) || { halfDays: 0, absents: 0 };
      
      // Total leaves taken in month (approved leave days + attendance absents/half days)
      const totalLeavesTaken = unpaidDays + attAbsents + (attHalfDays * 0.5);

      // Perfect Attendance Bonus: If 0 leaves taken in month, award perfect attendance bonus
      let perfectAttendanceBonus = 0;
      if (totalLeavesTaken === 0) {
        perfectAttendanceBonus = perfectAttendanceBonusAmt;
      }

      let unpaidDeduction = 0;

      // Check if HR manually customized the deduction for this employee
      if (customDeductionByUser.has(emp.id)) {
        unpaidDeduction = customDeductionByUser.get(emp.id)!;
      } else {
        // Free leave allowance rule: if total leaves taken > monthlyFreeLeaves (e.g. 4 days), calculate excess leave deduction
        if (totalLeavesTaken > monthlyFreeLeaves) {
          const excessDays = totalLeavesTaken - monthlyFreeLeaves;
          unpaidDeduction += Math.round(excessDays * dailyRate * 100) / 100;
        } else {
          // 1. Calculate Half Day deduction (from attendance)
          if (attHalfDays > 0) {
            const halfDayRule = deductionMap.get("half day") || { type: "percentage", value: 50 };
            if (halfDayRule.type === "percentage") {
              unpaidDeduction += Math.round((dailyRate * (halfDayRule.value / 100)) * attHalfDays * 100) / 100;
            } else {
              unpaidDeduction += Math.round(halfDayRule.value * attHalfDays * 100) / 100;
            }
          }

          // 2. Calculate Absent deduction (from attendance)
          if (attAbsents > 0) {
            const fullDayRule = deductionMap.get("full day") || { type: "percentage", value: 100 };
            if (fullDayRule.type === "percentage") {
              unpaidDeduction += Math.round((dailyRate * (fullDayRule.value / 100)) * attAbsents * 100) / 100;
            } else {
              unpaidDeduction += Math.round(fullDayRule.value * attAbsents * 100) / 100;
            }
          }
        }

        // 3. Calculate approved leave deductions
        const { data: leaveReqs } = await supabaseAdmin
          .from("leave_requests")
          .select("id, type, days, unpaid_days, escalated")
          .eq("user_id", emp.id)
          .eq("status", "Approved")
          .lte("from_date", monthEnd)
          .gte("to_date", monthStart);

        for (const leave of leaveReqs || []) {
          const leaveDays = Number(leave.days) || 0;
          const leaveUnpaid = Number(leave.unpaid_days) || 0;
          const typeLower = (leave.type || "").toLowerCase();

          let rule = deductionMap.get(typeLower);
          if (!rule && (leave.escalated || leaveDays > 5)) {
            rule = deductionMap.get("long leave");
          }
          if (!rule && leaveUnpaid > 0) {
            rule = deductionMap.get("full day") || { type: "percentage", value: 100 };
          }

          if (rule) {
            const count = leaveDays === 0.5 ? 0.5 : (leaveUnpaid > 0 ? leaveUnpaid : 0);
            if (count > 0 && rule.value > 0) {
              let amt = 0;
              if (rule.type === "percentage") {
                amt = Math.round((dailyRate * (rule.value / 100)) * count * 100) / 100;
              } else {
                amt = Math.round(rule.value * count * 100) / 100;
              }
              unpaidDeduction += amt;

              // Track this deduction
              await supabaseAdmin.from("leave_deduction_tracking").upsert(
                {
                  user_id: emp.id,
                  company_id: session!.companyId,
                  leave_request_id: leave.id,
                  month,
                  year,
                  leave_type: leave.type,
                  days_taken: count,
                  deduction_amount: amt,
                  deduction_type: rule.type,
                  created_at: new Date().toISOString(),
                },
                { onConflict: "user_id,leave_request_id,month,year" }
              );
            }
          }
        }
      }

      unpaidDeduction = Math.round(unpaidDeduction * 100) / 100;

      // Check company module toggles & customizable sales target commission settings
      const { data: compData } = session!.companyId ? await supabaseAdmin.from("companies").select("active_modules").eq("id", session!.companyId).maybeSingle() : { data: null };
      const compModules = (compData?.active_modules as Record<string, any>) || {};

      const targetThreshold = Number(compModules.sales_target_threshold) || 100000;
      const targetBonus = Number(compModules.sales_target_bonus) || 5000;

      const empSales = salesCommissionByUser.get(emp.id);
      let calculatedSalesCommission = 0;
      if (empSales) {
        calculatedSalesCommission = empSales.totalCommission;
        if (empSales.totalRevenue >= targetThreshold) {
          calculatedSalesCommission += targetBonus;
        }
      }

      const existing = existingByUser.get(emp.id) || { allowances: 0, commission: 0, bonus: 0, perfect_attendance_bonus: 0, overtime: 0, advance_deduction: 0, short_deduction: 0 };
      const allowances = existing.allowances;
      const commission = existing.commission > 0 ? existing.commission : calculatedSalesCommission;
      const bonus = existing.bonus;
      const finalPerfectAttendanceBonus = existing.perfect_attendance_bonus || perfectAttendanceBonus;
      const overtime = existing.overtime;

      // Salary Advance & Shortage Auto-Deductions (or preserved manual override)
      const advanceDeduction = existing.advance_deduction || advancesByUser.get(emp.id) || 0;
      const shortDeduction = existing.short_deduction || shortagesByUser.get(emp.id) || 0;

      const isEpfEtfEnabled = compModules.epf_etf !== false;
      const isApitEnabled = compModules.apit !== false;

      const epf = isEpfEtfEnabled ? Math.round(basic * 0.08 * 100) / 100 : 0;
      const epfEmployer = isEpfEtfEnabled ? Math.round(basic * 0.12 * 100) / 100 : 0;
      const etf = isEpfEtfEnabled ? Math.round(basic * 0.03 * 100) / 100 : 0;
      const apit = isApitEnabled ? computeAPIT(basic + allowances + commission + bonus + finalPerfectAttendanceBonus + overtime) : 0;
      const { qualificationPct, disciplinaryPct } = await getSalaryModifierPercentages(
        supabaseAdmin,
        emp.id,
        emp.education_qualification,
        session!.companyId!
      );
      const qualificationAllowance = Math.round(((basic * qualificationPct) / 100) * 100) / 100;
      const disciplinaryDeduction = Math.round(((basic * disciplinaryPct) / 100) * 100) / 100;
      const net =
        Math.round(
          (basic + allowances + commission + bonus + finalPerfectAttendanceBonus + overtime + qualificationAllowance - epf - apit - unpaidDeduction - advanceDeduction - disciplinaryDeduction - shortDeduction) * 100
        ) / 100;

      const { error: upsertError } = await supabaseAdmin.from("payslips").upsert(
        {
          user_id: emp.id,
          month,
          year,
          basic,
          allowances,
          commission,
          bonus,
          perfect_attendance_bonus: finalPerfectAttendanceBonus,
          overtime,
          epf,
          epf_employer: epfEmployer,
          etf,
          apit,
          qualification_allowance: qualificationAllowance,
          disciplinary_deduction: disciplinaryDeduction,
          unpaid_days: unpaidDays,
          unpaid_deduction: unpaidDeduction,
          advance_deduction: advanceDeduction,
          short_deduction: shortDeduction,
          free_leave_allowance: monthlyFreeLeaves,
          total_leaves_taken: totalLeavesTaken,
          net,
          status: "Processing",
          approval_status: "pending_director_approval",
          source: "auto_sync",
          synced_at: new Date().toISOString(),
        },
        { onConflict: "user_id,month,year,source", ignoreDuplicates: false }
      );
      if (upsertError) {
        skipped.push(emp.name);
      } else {
        synced.push(emp.name);
      }
    } else {
      skipped.push(emp.name);
    }
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "payroll.bulk_sync",
    target: `${synced.length} employees`,
    meta: { month, year, synced: synced.length, skipped: skipped.length, skippedNames: skipped },
  });

  // Only an HR Director or Super Admin can finalize (see
  // canFinalizePayroll) — let them know a run is ready to review, the
  // same pattern used for leave requests and offboarding approvals.
  if (synced.length > 0) {
    await notifyRoles(
      ["hr_director", "super_admin"],
      "Payroll ready for review",
      `${session!.name} processed payroll for ${month} ${year} — ${synced.length} payslip(s) are pending finalization.`,
      session!.sub,
      session!.companyId
    );
  }

  return NextResponse.json({ month, year, synced: synced.length, skipped: skipped.length, skippedNames: skipped });
}

// PATCH /api/payroll — HR Director or Super Admin finalizes every
// pending_director_approval payslip for a given month/year, making it
// visible to employees ("Payroll Finalization" step from the spec).
export async function PATCH(req: Request) {
  const session = await getSession();
  if (!canFinalizePayroll(session)) {
    return NextResponse.json({ error: "Only an HR Director or Super Admin can finalize payroll" }, { status: 403 });
  }
  const { month, year } = await req.json();
  if (!month || !year) return NextResponse.json({ error: "month and year are required" }, { status: 400 });
  if (!session!.companyId) {
    return NextResponse.json({ error: "Platform admins can't finalize payroll — that's per-company" }, { status: 400 });
  }

  // payslips has no company_id column — scope by first resolving this
  // company's employee ids, same pattern as GET above. See MULTI_TENANT_GUIDE.md.
  const { data: companyEmployees } = await supabaseAdmin.from("users").select("id").eq("company_id", session!.companyId);
  const companyUserIds = (companyEmployees || []).map((e) => e.id);
  if (companyUserIds.length === 0) return NextResponse.json({ finalized: 0 });

  const { data: updated, error } = await supabaseAdmin
    .from("payslips")
    .update({ status: "Paid", approval_status: "finalized", approved_by: session!.sub, approved_at: new Date().toISOString() })
    .eq("month", month)
    .eq("year", year)
    .eq("approval_status", "pending_director_approval")
    .in("user_id", companyUserIds)
    .select("id, user_id");
  if (error) return NextResponse.json({ error: "Could not finalize payroll" }, { status: 500 });

  // Update status of linked shortage/damage expenses to 'Deducted in Payroll'
  try {
    await supabaseAdmin
      .from("shortage_expenses")
      .update({ status: "Deducted in Payroll", month, year, updated_at: new Date().toISOString() })
      .eq("company_id", session!.companyId)
      .eq("status", "Pending")
      .in("user_id", companyUserIds);
  } catch (err) {
    console.error("Error updating shortage expenses status on payroll finalization:", err);
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "payroll.finalize",
    target: `${month} ${year}`,
    meta: { count: updated?.length ?? 0 },
  });

  return NextResponse.json({ finalized: updated?.length ?? 0 });
}
