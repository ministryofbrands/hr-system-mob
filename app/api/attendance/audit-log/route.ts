import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate, getColomboTime, calculateHoursWorked } from "@/lib/time";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json(
      { error: "Forbidden - Attendance audit log access is restricted to System Administrators and HR Directors" },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const monthParam = searchParams.get("month");
    const yearParam = searchParams.get("year");
    const startDateParam = searchParams.get("startDate") || searchParams.get("fromDate");
    const endDateParam = searchParams.get("endDate") || searchParams.get("toDate");
    const targetDate = searchParams.get("date") || getColomboDate();
    const today = getColomboDate();
    const currentTime = getColomboTime();

    let startDate = targetDate;
    let endDate = targetDate;

    if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [yStr, mStr] = monthParam.split("-");
      const year = parseInt(yStr, 10);
      const monthNum = parseInt(mStr, 10);
      const lastDay = new Date(year, monthNum, 0).getDate();
      startDate = `${monthParam}-01`;
      endDate = `${monthParam}-${String(lastDay).padStart(2, "0")}`;
    } else if (startDateParam && endDateParam) {
      startDate = startDateParam;
      endDate = endDateParam;
      if (startDate > endDate) {
        const tmp = startDate;
        startDate = endDate;
        endDate = tmp;
      }
    } else if (startDateParam) {
      startDate = startDateParam;
      endDate = startDateParam;
    }

    let query = supabaseAdmin
      .from("attendance")
      .select("*, employee:users!attendance_user_id_fkey(id, name, email, department, title, company_id, branch_name, employee_code)");

    if (startDate === endDate) {
      query = query
        .eq("date", startDate)
        .order("check_in", { ascending: true, nullsFirst: false });
    } else {
      query = query
        .gte("date", startDate)
        .lte("date", endDate)
        .order("date", { ascending: true })
        .order("check_in", { ascending: true, nullsFirst: false });
    }

    if (!session.isPlatformAdmin && session.companyId) {
      query = query.eq("company_id", session.companyId);
    }

    const { data: records, error } = await query;
    if (error) {
      console.error("Error fetching attendance audit log:", error);
      return NextResponse.json({ error: "Could not fetch attendance audit log" }, { status: 500 });
    }

    // Process & enrich records with manual override flags, worked hours, and login time details
    const auditLogs = (records || []).map((rec: any) => {
      const notes = String(rec.notes || "");
      const isBiometric = notes.includes("Physical Biometric Punch") || notes.includes("Hikvision") || notes.includes("Fingerprint") || String(rec.location_name || "").includes("Terminal");
      const isManual =
        notes.includes("Manual HR") ||
        notes.includes("[Manual HR Entry]") ||
        notes.includes("Manual") ||
        (rec.wfh_task_note && rec.wfh_task_note.includes("Manual HR")) ||
        (rec.location_name && rec.location_name.includes("Manual HR"));
      
      let entryType: "manual" | "wfh" | "realtime" = "realtime";
      if (isManual) entryType = "manual";
      else if (rec.wfh_mode) entryType = "wfh";

      let finalHours = Number(rec.hours) || 0;
      const isShiftActive = !rec.check_out && !!rec.check_in && rec.date === today;
      let elapsedHours = 0;

      if (isShiftActive) {
        elapsedHours = calculateHoursWorked(rec.check_in, currentTime);
      } else if (finalHours === 0 && rec.check_in && rec.check_out) {
        finalHours = calculateHoursWorked(rec.check_in, rec.check_out);
      }

      return {
        id: rec.id,
        user_id: rec.user_id,
        employee_name: rec.employee?.name || "Unknown Employee",
        employee_email: rec.employee?.email || "",
        employee_code: rec.employee?.employee_code || "",
        department: rec.employee?.department || "General",
        title: rec.employee?.title || "Staff Member",
        branch_name: rec.employee?.branch_name || rec.location_name || "Headquarters",
        date: rec.date,
        check_in: rec.check_in,
        check_out: rec.check_out,
        hours: isShiftActive ? elapsedHours : finalHours,
        elapsed_hours: elapsedHours,
        is_shift_active: isShiftActive,
        status: rec.status,
        wfh_mode: rec.wfh_mode,
        is_manual: isManual,
        is_biometric: isBiometric,
        entry_type: entryType,
        location_name: isBiometric
          ? "Fingerprint Terminal"
          : rec.location_name || "Office HQ",
        notes: rec.notes || null,
        geo_lat: rec.geo_lat,
        geo_lng: rec.geo_lng,
        wfh_task_note: rec.wfh_task_note,
        created_at: rec.created_at,
        updated_at: rec.updated_at,
      };
    });

    // -------------------------------------------------------------------------
    // Compute Monthly Days Worked for ALL Employees (including manual marks)
    // -------------------------------------------------------------------------
    const resolvedMonth = monthParam || (startDate ? startDate.slice(0, 7) : today.slice(0, 7));
    const [yStr, mStr] = resolvedMonth.split("-");
    const mYear = parseInt(yStr, 10) || new Date().getFullYear();
    const mMonth = parseInt(mStr, 10) || (new Date().getMonth() + 1);
    const mDaysCount = new Date(mYear, mMonth, 0).getDate();
    const mStart = `${resolvedMonth}-01`;
    const mEnd = `${resolvedMonth}-${String(mDaysCount).padStart(2, "0")}`;

    // Fetch all active company employees
    let empQuery = supabaseAdmin
      .from("users")
      .select("id, name, email, employee_code, department, title, branch_name, avatar_color")
      .eq("account_status", "active")
      .is("deleted_at", null);

    if (!session.isPlatformAdmin && session.companyId) {
      empQuery = empQuery.eq("company_id", session.companyId);
    }
    const { data: allActiveEmps } = await empQuery.order("name", { ascending: true });

    // Fetch all attendance records for the month across company
    let monthAttQuery = supabaseAdmin
      .from("attendance")
      .select("id, user_id, date, status, check_in, check_out, hours, notes, wfh_mode, wfh_task_note, location_name")
      .gte("date", mStart)
      .lte("date", mEnd);

    if (!session.isPlatformAdmin && session.companyId) {
      monthAttQuery = monthAttQuery.eq("company_id", session.companyId);
    }
    const { data: monthAttRecords } = await monthAttQuery;

    // Group month records by user_id
    const userRecordsMap = new Map<string, any[]>();
    (monthAttRecords || []).forEach((r: any) => {
      const list = userRecordsMap.get(r.user_id) || [];
      list.push(r);
      userRecordsMap.set(r.user_id, list);
    });

    const monthlyEmployeeSummaries = (allActiveEmps || []).map((emp: any) => {
      const recs = userRecordsMap.get(emp.id) || [];
      
      const datesWorkedSet = new Set<string>();
      let biometricDays = 0;
      let manualDays = 0;
      let wfhDays = 0;
      let lateDays = 0;
      let halfDays = 0;
      let absentDays = 0;
      let totalHours = 0;

      // Group records of this employee by unique date
      const dateMap = new Map<string, any>();
      recs.forEach((r: any) => {
        if (!dateMap.has(r.date)) {
          dateMap.set(r.date, r);
        }
      });

      dateMap.forEach((r: any, dStr: string) => {
        const s = String(r.status || "").toLowerCase();
        const isAbsent = s === "absent";
        if (isAbsent) {
          absentDays++;
          return;
        }

        const isWorked =
          !!r.check_in ||
          s.includes("present") ||
          s.includes("late") ||
          s.includes("half day") ||
          s.includes("half_day");

        if (isWorked) {
          datesWorkedSet.add(dStr);
          totalHours += Number(r.hours) || 0;

          const n = String(r.notes || "");
          const isBio = n.includes("Physical Biometric Punch") || n.includes("Hikvision") || n.includes("Fingerprint") || String(r.location_name || "").includes("Terminal");
          const isMan =
            n.includes("Manual HR") ||
            n.includes("[Manual HR Entry]") ||
            n.includes("Manual") ||
            (r.wfh_task_note && r.wfh_task_note.includes("Manual HR")) ||
            (r.location_name && r.location_name.includes("Manual HR"));

          if (isBio) biometricDays++;
          else if (isMan) manualDays++;
          else if (r.wfh_mode || s.includes("wfh")) wfhDays++;
          else biometricDays++; // default check-in

          if (s.includes("late")) lateDays++;
          if (s.includes("half")) halfDays++;
        }
      });

      return {
        user_id: emp.id,
        employee_name: emp.name,
        employee_email: emp.email,
        employee_code: emp.employee_code || "—",
        department: emp.department || "General",
        title: emp.title || "Staff Member",
        branch_name: emp.branch_name || "Headquarters",
        avatar_color: emp.avatar_color || "#3b82f6",
        total_days_worked: datesWorkedSet.size,
        biometric_days: biometricDays,
        manual_days: manualDays,
        wfh_days: wfhDays,
        late_days: lateDays,
        half_days: halfDays,
        absent_days: absentDays,
        total_hours: Math.round(totalHours * 100) / 100,
        dates_worked: Array.from(datesWorkedSet).sort(),
      };
    }).sort((a: any, b: any) => b.total_days_worked - a.total_days_worked || a.employee_name.localeCompare(b.employee_name));

    // -------------------------------------------------------------------------
    // Compute Yearly Days Worked for ALL Employees across the year
    // -------------------------------------------------------------------------
    const resolvedYear = yearParam || (startDate ? startDate.slice(0, 4) : today.slice(0, 4));
    const yStart = `${resolvedYear}-01-01`;
    const yEnd = `${resolvedYear}-12-31`;

    let yearAttQuery = supabaseAdmin
      .from("attendance")
      .select("id, user_id, date, status, check_in, check_out, hours, notes, wfh_mode, wfh_task_note, location_name")
      .gte("date", yStart)
      .lte("date", yEnd);

    if (!session.isPlatformAdmin && session.companyId) {
      yearAttQuery = yearAttQuery.eq("company_id", session.companyId);
    }
    const { data: yearAttRecords } = await yearAttQuery;

    const userYearRecordsMap = new Map<string, any[]>();
    (yearAttRecords || []).forEach((r: any) => {
      const list = userYearRecordsMap.get(r.user_id) || [];
      list.push(r);
      userYearRecordsMap.set(r.user_id, list);
    });

    const yearlyEmployeeSummaries = (allActiveEmps || []).map((emp: any) => {
      const recs = userYearRecordsMap.get(emp.id) || [];
      const datesWorkedSet = new Set<string>();
      let biometricDays = 0;
      let manualDays = 0;
      let wfhDays = 0;
      let lateDays = 0;
      let halfDays = 0;
      let absentDays = 0;
      let totalHours = 0;
      const monthCounts = Array(12).fill(0);

      const dateMap = new Map<string, any>();
      recs.forEach((r: any) => {
        if (!dateMap.has(r.date)) {
          dateMap.set(r.date, r);
        }
      });

      dateMap.forEach((r: any, dStr: string) => {
        const s = String(r.status || "").toLowerCase();
        const isAbsent = s === "absent";
        if (isAbsent) {
          absentDays++;
          return;
        }

        const isWorked =
          !!r.check_in ||
          s.includes("present") ||
          s.includes("late") ||
          s.includes("half day") ||
          s.includes("half_day");

        if (isWorked) {
          datesWorkedSet.add(dStr);
          totalHours += Number(r.hours) || 0;

          const mIdx = parseInt(dStr.slice(5, 7), 10) - 1;
          if (mIdx >= 0 && mIdx < 12) {
            monthCounts[mIdx]++;
          }

          const n = String(r.notes || "");
          const isBio = n.includes("Physical Biometric Punch") || n.includes("Hikvision") || n.includes("Fingerprint") || String(r.location_name || "").includes("Terminal");
          const isMan =
            n.includes("Manual HR") ||
            n.includes("[Manual HR Entry]") ||
            n.includes("Manual") ||
            (r.wfh_task_note && r.wfh_task_note.includes("Manual HR")) ||
            (r.location_name && r.location_name.includes("Manual HR"));

          if (isBio) biometricDays++;
          else if (isMan) manualDays++;
          else if (r.wfh_mode || s.includes("wfh")) wfhDays++;
          else biometricDays++;

          if (s.includes("late")) lateDays++;
          if (s.includes("half")) halfDays++;
        }
      });

      return {
        user_id: emp.id,
        employee_name: emp.name,
        employee_email: emp.email,
        employee_code: emp.employee_code || "—",
        department: emp.department || "General",
        title: emp.title || "Staff Member",
        branch_name: emp.branch_name || "Headquarters",
        avatar_color: emp.avatar_color || "#3b82f6",
        total_days_worked: datesWorkedSet.size,
        biometric_days: biometricDays,
        manual_days: manualDays,
        wfh_days: wfhDays,
        late_days: lateDays,
        half_days: halfDays,
        absent_days: absentDays,
        total_hours: Math.round(totalHours * 100) / 100,
        month_counts: monthCounts,
      };
    }).sort((a: any, b: any) => b.total_days_worked - a.total_days_worked || a.employee_name.localeCompare(b.employee_name));

    return NextResponse.json({
      date: startDate === endDate ? startDate : `${startDate} to ${endDate}`,
      startDate,
      endDate,
      month: resolvedMonth,
      year: resolvedYear,
      total_records: auditLogs.length,
      auditLogs,
      monthlyEmployeeSummaries,
      yearlyEmployeeSummaries,
    });
  } catch (err) {
    console.error("Attendance audit log GET exception:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
