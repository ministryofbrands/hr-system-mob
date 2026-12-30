import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const WORKING_DAYS_PER_MONTH = 26;

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || !requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!session.companyId) {
    return NextResponse.json({ error: "Platform admins don't have company leave deductions" }, { status: 400 });
  }

  try {
    const url = new URL(req.url);
    const month = url.searchParams.get("month") || MONTH_NAMES[new Date().getMonth()];
    const year = Number(url.searchParams.get("year")) || new Date().getFullYear();

    const monthIndex = MONTH_NAMES.indexOf(month);
    if (monthIndex === -1) {
      return NextResponse.json({ error: "Invalid month name" }, { status: 400 });
    }

    const monthStart = new Date(year, monthIndex, 1).toISOString().slice(0, 10);
    const monthEnd = new Date(year, monthIndex + 1, 0).toISOString().slice(0, 10);

    // 1. Fetch company active employees
    const { data: employees, error: empError } = await supabaseAdmin
      .from("users")
      .select("id, name, email, department, title, base_salary, avatar_color, role")
      .eq("company_id", session.companyId)
      .is("deleted_at", null)
      .order("name");

    if (empError) {
      return NextResponse.json({ error: "Could not load employees" }, { status: 500 });
    }

    const employeeIds = (employees || []).map((e) => e.id);
    if (employeeIds.length === 0) {
      return NextResponse.json({
        month,
        year,
        employees: [],
        stats: { totalDeductions: 0, totalImpactedEmployees: 0, totalHalfDays: 0, totalLeaveDays: 0 },
        settings: [],
      });
    }

    // 2. Fetch active deduction settings
    const { data: rawSettings } = await supabaseAdmin
      .from("leave_deduction_settings")
      .select("*")
      .eq("company_id", session.companyId)
      .eq("is_active", true);

    const settings = rawSettings || [];
    const settingsMap = new Map<string, { type: "percentage" | "fixed_amount"; value: number; description?: string }>();
    for (const s of settings) {
      settingsMap.set(s.leave_type.toLowerCase(), {
        type: s.deduction_type,
        value: Number(s.deduction_value),
        description: s.description,
      });
    }

    // Default fallbacks if not configured
    if (!settingsMap.has("half day")) {
      settingsMap.set("half day", { type: "percentage", value: 50 });
    }
    if (!settingsMap.has("full day")) {
      settingsMap.set("full day", { type: "percentage", value: 100 });
    }
    if (!settingsMap.has("casual")) {
      settingsMap.set("casual", { type: "percentage", value: 100 });
    }
    if (!settingsMap.has("medical")) {
      settingsMap.set("medical", { type: "fixed_amount", value: 0 });
    }
    if (!settingsMap.has("long leave")) {
      settingsMap.set("long leave", { type: "percentage", value: 100 });
    }

    // 3. Fetch attendance records (Half Day, Absent) in this month
    const { data: attendanceRecords } = await supabaseAdmin
      .from("attendance")
      .select("id, user_id, date, status, check_in, check_out")
      .in("user_id", employeeIds)
      .gte("date", monthStart)
      .lte("date", monthEnd)
      .in("status", ["Half Day", "Half Day (WFH)", "Absent"]);

    // 4. Fetch approved leave requests overlapping this month
    const { data: leaveRequests } = await supabaseAdmin
      .from("leave_requests")
      .select("id, user_id, type, from_date, to_date, days, unpaid_days, escalated, reason")
      .in("user_id", employeeIds)
      .eq("status", "Approved")
      .lte("from_date", monthEnd)
      .gte("to_date", monthStart);

    // 5. Fetch custom deduction tracking for this month/year
    const { data: trackingRecords } = await supabaseAdmin
      .from("leave_deduction_tracking")
      .select("id, user_id, leave_request_id, leave_type, days_taken, deduction_amount, deduction_type, customized_by, customized_at, notes")
      .in("user_id", employeeIds)
      .eq("month", month)
      .eq("year", year);

    const trackingByUser = new Map<string, typeof trackingRecords>();
    for (const track of trackingRecords || []) {
      const existing = trackingByUser.get(track.user_id) || [];
      existing.push(track);
      trackingByUser.set(track.user_id, existing);
    }

    // 6. Aggregate per employee
    let totalDeductions = 0;
    let totalImpactedEmployees = 0;
    let totalHalfDays = 0;
    let totalLeaveDays = 0;

    const summaryList = (employees || []).map((emp) => {
      const basic = Number(emp.base_salary) || 0;
      const dailyRate = Math.round((basic / WORKING_DAYS_PER_MONTH) * 100) / 100;

      // Attendance records for this emp
      const empAttendance = (attendanceRecords || []).filter((a) => a.user_id === emp.id);
      const halfDayAttCount = empAttendance.filter((a) => a.status === "Half Day" || a.status === "Half Day (WFH)").length;
      const absentAttCount = empAttendance.filter((a) => a.status === "Absent").length;

      // Leave records for this emp
      const empLeaves = (leaveRequests || []).filter((l) => l.user_id === emp.id);
      let casualDays = 0;
      let medicalDays = 0;
      let annualDays = 0;
      let longLeaveDays = 0;
      let leaveHalfDays = 0;
      let unpaidDays = 0;

      const breakdownItems: Array<{
        category: string;
        source: string;
        count: number;
        rate: string;
        amount: number;
        notes?: string;
      }> = [];

      for (const leave of empLeaves) {
        const leaveDays = Number(leave.days) || 0;
        const leaveUnpaid = Number(leave.unpaid_days) || 0;
        const typeLower = (leave.type || "").toLowerCase();

        if (leaveDays === 0.5) {
          leaveHalfDays += 0.5;
        } else if (typeLower === "casual") {
          casualDays += leaveDays;
        } else if (typeLower === "medical") {
          medicalDays += leaveDays;
        } else if (typeLower === "annual") {
          annualDays += leaveDays;
        }

        if (leave.escalated || leaveDays > 5 || typeLower.includes("long") || typeLower.includes("unpaid")) {
          longLeaveDays += leaveDays;
        }
        if (leaveUnpaid > 0) {
          unpaidDays += leaveUnpaid;
        }
      }

      const totalEmpHalfDays = halfDayAttCount + leaveHalfDays;
      totalHalfDays += totalEmpHalfDays;
      totalLeaveDays += casualDays + medicalDays + longLeaveDays + unpaidDays;

      let calculatedDeduction = 0;

      // 1. Half Day deduction
      if (totalEmpHalfDays > 0) {
        const rule = settingsMap.get("half day") || { type: "percentage", value: 50 };
        let amt = 0;
        if (rule.type === "percentage") {
          amt = Math.round((dailyRate * (rule.value / 100)) * totalEmpHalfDays * 100) / 100;
        } else {
          amt = Math.round(rule.value * totalEmpHalfDays * 100) / 100;
        }
        calculatedDeduction += amt;
        breakdownItems.push({
          category: "Half Day",
          source: `${halfDayAttCount} attendance + ${leaveHalfDays} leave`,
          count: totalEmpHalfDays,
          rate: rule.type === "percentage" ? `${rule.value}% of daily rate` : `LKR ${rule.value} flat`,
          amount: amt,
        });
      }

      // 2. Full Day / Absent deduction
      if (absentAttCount > 0) {
        const rule = settingsMap.get("full day") || { type: "percentage", value: 100 };
        let amt = 0;
        if (rule.type === "percentage") {
          amt = Math.round((dailyRate * (rule.value / 100)) * absentAttCount * 100) / 100;
        } else {
          amt = Math.round(rule.value * absentAttCount * 100) / 100;
        }
        calculatedDeduction += amt;
        breakdownItems.push({
          category: "Full Day Absence",
          source: `${absentAttCount} absent day(s)`,
          count: absentAttCount,
          rate: rule.type === "percentage" ? `${rule.value}% of daily rate` : `LKR ${rule.value} flat`,
          amount: amt,
        });
      }

      // 3. Casual leave unpaid/deduction
      if (casualDays > 0) {
        const rule = settingsMap.get("casual");
        if (rule && rule.value > 0) {
          // If casual days have unpaid days or rule specifies cut
          const daysToDeduct = unpaidDays > 0 ? Math.min(casualDays, unpaidDays) : 0;
          if (daysToDeduct > 0) {
            const amt = rule.type === "percentage"
              ? Math.round((dailyRate * (rule.value / 100)) * daysToDeduct * 100) / 100
              : Math.round(rule.value * daysToDeduct * 100) / 100;
            calculatedDeduction += amt;
            breakdownItems.push({
              category: "Casual Leave",
              source: `${daysToDeduct} unpaid casual day(s)`,
              count: daysToDeduct,
              rate: rule.type === "percentage" ? `${rule.value}% of daily rate` : `LKR ${rule.value} flat`,
              amount: amt,
            });
          }
        }
      }

      // 4. Medical leave deduction (if policy applies)
      if (medicalDays > 0) {
        const rule = settingsMap.get("medical");
        if (rule && rule.value > 0) {
          const amt = rule.type === "percentage"
            ? Math.round((dailyRate * (rule.value / 100)) * medicalDays * 100) / 100
            : Math.round(rule.value * medicalDays * 100) / 100;
          calculatedDeduction += amt;
          breakdownItems.push({
            category: "Medical Leave",
            source: `${medicalDays} medical day(s)`,
            count: medicalDays,
            rate: rule.type === "percentage" ? `${rule.value}% of daily rate` : `LKR ${rule.value} flat`,
            amount: amt,
          });
        }
      }

      // 5. Long leave / unpaid general deduction
      if (longLeaveDays > 0 && unpaidDays > 0) {
        const rule = settingsMap.get("long leave") || { type: "percentage", value: 100 };
        const daysToDeduct = Math.min(longLeaveDays, unpaidDays);
        if (daysToDeduct > 0) {
          const amt = rule.type === "percentage"
            ? Math.round((dailyRate * (rule.value / 100)) * daysToDeduct * 100) / 100
            : Math.round(rule.value * daysToDeduct * 100) / 100;
          calculatedDeduction += amt;
          breakdownItems.push({
            category: "Long Leave / Unpaid",
            source: `${daysToDeduct} extended leave day(s)`,
            count: daysToDeduct,
            rate: rule.type === "percentage" ? `${rule.value}% of daily rate` : `LKR ${rule.value} flat`,
            amount: amt,
          });
        }
      }

      // Check if there is an existing customization/override
      const empTracking = trackingByUser.get(emp.id) || [];
      const primaryTrack = empTracking[0];
      const hasCustomOverride = primaryTrack && primaryTrack.customized_by != null;
      const finalDeduction = hasCustomOverride
        ? Number(primaryTrack.deduction_amount)
        : Math.round(calculatedDeduction * 100) / 100;

      if (finalDeduction > 0) {
        totalDeductions += finalDeduction;
        totalImpactedEmployees += 1;
      }

      return {
        id: emp.id,
        name: emp.name,
        email: emp.email,
        department: emp.department,
        title: emp.title,
        avatar_color: emp.avatar_color,
        baseSalary: basic,
        dailyRate,
        halfDaysCount: totalEmpHalfDays,
        absentDaysCount: absentAttCount,
        casualDaysCount: casualDays,
        medicalDaysCount: medicalDays,
        longLeaveDaysCount: longLeaveDays,
        unpaidDaysCount: unpaidDays,
        calculatedDeduction: Math.round(calculatedDeduction * 100) / 100,
        customizedDeduction: hasCustomOverride ? Number(primaryTrack.deduction_amount) : null,
        finalDeduction,
        hasCustomOverride,
        customNotes: primaryTrack?.notes || "",
        trackingId: primaryTrack?.id || null,
        breakdown: breakdownItems,
      };
    });

    return NextResponse.json({
      month,
      year,
      employees: summaryList,
      stats: {
        totalDeductions: Math.round(totalDeductions * 100) / 100,
        totalImpactedEmployees,
        totalHalfDays,
        totalLeaveDays,
      },
      settings,
    });
  } catch (err) {
    console.error("Error generating leave deductions summary:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
