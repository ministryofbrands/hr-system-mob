import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate, getColomboTime, calculateHoursWorked, formatTimeDisplay } from "@/lib/time";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = [
    "super_admin",
    "system_admin",
    "hr_director",
    "hr_admin",
    "accountant",
    "admin",
    "hr",
    "head_of_sales",
    "stock_manager",
  ];
  const isEmployee = session.role === "employee";

  // Allow all admin/management/accountant roles to generate company registers.
  // Allow employees to print/export their personal verified attendance register.
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role) && !isEmployee) {
    return NextResponse.json(
      { error: "Forbidden - Attendance report access is restricted" },
      { status: 403 }
    );
  }

  try {
    const { searchParams } = new URL(req.url);
    const monthParam = searchParams.get("month"); // e.g. "2026-10"
    const yearParam = searchParams.get("year"); // e.g. "2026"
    const startDateParam = searchParams.get("startDate") || searchParams.get("fromDate") || searchParams.get("from");
    const endDateParam = searchParams.get("endDate") || searchParams.get("toDate") || searchParams.get("to");
    const singleDateParam = searchParams.get("date");
    const branchFilter = searchParams.get("branch") || "all";
    const typeFilter = searchParams.get("type") || "all";
    const format = searchParams.get("format"); // "csv" or html
    const today = getColomboDate();
    const currentTime = getColomboTime();

    // Determine report date bounds and mode
    let startDate: string;
    let endDate: string;
    let reportMode: "month" | "range" | "single" | "year" = "single";
    let periodHeading = "";
    let periodSub = "";

    if (yearParam && /^\d{4}$/.test(yearParam)) {
      const year = parseInt(yearParam, 10);
      startDate = `${year}-01-01`;
      endDate = `${year}-12-31`;
      reportMode = "year";
      periodHeading = `Annual Attendance Register — ${year}`;
      periodSub = `Official Full-Year Audit Register (${startDate} to ${endDate})`;
    } else if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
      const [yStr, mStr] = monthParam.split("-");
      const year = parseInt(yStr, 10);
      const monthNum = parseInt(mStr, 10);
      const lastDay = new Date(year, monthNum, 0).getDate();
      startDate = `${monthParam}-01`;
      endDate = `${monthParam}-${String(lastDay).padStart(2, "0")}`;
      reportMode = "month";
      const monthName = new Date(year, monthNum - 1, 1).toLocaleDateString("en-US", {
        month: "long",
        year: "numeric",
      });
      periodHeading = `Monthly Register: ${monthName}`;
      periodSub = `Complete calendar month from ${startDate} to ${endDate}`;
    } else if (startDateParam && endDateParam) {
      startDate = startDateParam;
      endDate = endDateParam;
      if (startDate > endDate) {
        const tmp = startDate;
        startDate = endDate;
        endDate = tmp;
      }
      reportMode = startDate === endDate ? "single" : "range";
      if (reportMode === "range") {
        periodHeading = `Period Register: ${startDate} to ${endDate}`;
        periodSub = `Custom range spanning ${startDate} through ${endDate}`;
      } else {
        periodHeading = `Daily Register: ${startDate}`;
        periodSub = `Single-day verified attendance register`;
      }
    } else if (startDateParam) {
      startDate = startDateParam;
      endDate = startDateParam;
      reportMode = "single";
      periodHeading = `Daily Register: ${startDate}`;
      periodSub = `Single-day verified attendance register`;
    } else if (singleDateParam) {
      startDate = singleDateParam;
      endDate = singleDateParam;
      reportMode = "single";
      periodHeading = `Daily Register: ${startDate}`;
      periodSub = `Single-day verified attendance register`;
    } else {
      startDate = today;
      endDate = today;
      reportMode = "single";
      periodHeading = `Daily Register: ${startDate}`;
      periodSub = `Single-day verified attendance register`;
    }

    // Fetch company profile for branding (supports META CRAZE, MOB, and all tenants)
    let companyName = "MOB HR Enterprise";
    let companyLegalName = "";
    let companyLogoUrl = "";
    let companyAddress = "";
    let companyPhone = "";

    if (session.companyId) {
      const { data: comp } = await supabaseAdmin
        .from("companies")
        .select("name, legal_name, logo_url, address, phone")
        .eq("id", session.companyId)
        .maybeSingle();
      if (comp?.name) companyName = comp.name;
      if (comp?.legal_name) companyLegalName = comp.legal_name;
      if (comp?.logo_url) companyLogoUrl = comp.logo_url;
      if (comp?.address) companyAddress = comp.address;
      if (comp?.phone) companyPhone = comp.phone;
    }

    // Query records within the resolved date range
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

    // Filter to personal attendance if employee or explicitly requested
    const requestedUserId = searchParams.get("userId");
    const isPersonalScope = isEmployee || searchParams.get("scope") === "personal" || !!requestedUserId;
    if (isPersonalScope) {
      const filterId = isEmployee ? session.sub : (requestedUserId || session.sub);
      query = query.eq("user_id", filterId);
    }

    const { data: records, error } = await query;
    if (error) {
      console.error("Attendance report query error:", error);
      return NextResponse.json({ error: "Could not fetch attendance records" }, { status: 500 });
    }

    const auditLogs = (records || []).map((rec: any) => {
      const notes = String(rec.notes || "");
      const isBiometric = notes.includes("Physical Biometric Punch") || notes.includes("Hikvision") || notes.includes("Fingerprint");
      const isManual =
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

      let source = "System Real-Time";
      if (isBiometric) source = "Biometric Fingerprint";
      else if (isManual) source = "Manual HR Override";
      else if (rec.wfh_mode) source = "Work From Home (WFH)";

      return {
        id: rec.id,
        user_id: rec.user_id,
        employee_name: rec.employee?.name || "Unknown Staff",
        employee_email: rec.employee?.email || "—",
        employee_code: rec.employee?.employee_code || "—",
        department: rec.employee?.department || "General",
        title: rec.employee?.title || "Employee",
        branch_name: rec.employee?.branch_name || rec.location_name || "Headquarters",
        date: rec.date,
        check_in: rec.check_in,
        check_out: rec.check_out,
        hours: isShiftActive ? elapsedHours : finalHours,
        status: rec.status,
        entry_type: entryType,
        source,
        is_biometric: isBiometric,
        is_manual: isManual,
        is_wfh: !!rec.wfh_mode,
        is_active: isShiftActive,
        notes: rec.notes || rec.wfh_task_note || "—",
      };
    });

    const filtered = auditLogs.filter((log) => {
      const matchesBranch = branchFilter === "all" || log.branch_name === branchFilter;
      const matchesType = typeFilter === "all" || log.entry_type === typeFilter;
      return matchesBranch && matchesType;
    });

    // Check if CSV format is requested
    if (format === "csv") {
      const headers = [
        "Date",
        "Employee Code",
        "Employee Name",
        "Email",
        "Department",
        "Designation",
        "Branch",
        "Check In Time",
        "Check Out Time",
        "Shift Status",
        "Method / Source",
        "Remarks",
      ];
      const rows = [headers.join(",")];
      for (const l of filtered) {
        rows.push([
          `"${l.date}"`,
          `"${(l.employee_code || "").replace(/"/g, '""')}"`,
          `"${(l.employee_name || "").replace(/"/g, '""')}"`,
          `"${(l.employee_email || "").replace(/"/g, '""')}"`,
          `"${(l.department || "").replace(/"/g, '""')}"`,
          `"${(l.title || "").replace(/"/g, '""')}"`,
          `"${(l.branch_name || "").replace(/"/g, '""')}"`,
          `"${l.check_in || ""}"`,
          `"${l.check_out || ""}"`,
          `"${(l.status || "").replace(/"/g, '""')}"`,
          `"${(l.source || "").replace(/"/g, '""')}"`,
          `"${(l.notes || "").replace(/"/g, '""')}"`,
        ].join(","));
      }
      const csvContent = "\uFEFF" + rows.join("\r\n");
      const filename = `Attendance_Report_${startDate}${endDate !== startDate ? `_to_${endDate}` : ""}.csv`;
      return new NextResponse(csvContent, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    // Aggregate overall metrics
    const totalLogged = filtered.length;
    const uniqueEmployees = new Set(filtered.map((l) => l.user_id)).size;
    const realtimeCount = filtered.filter((l) => l.entry_type === "realtime").length;
    const manualCount = filtered.filter((l) => l.entry_type === "manual").length;
    const wfhCount = filtered.filter((l) => l.entry_type === "wfh").length;
    const biometricCount = filtered.filter((l) => l.is_biometric).length;
    const uniqueDaysWorked = new Set(filtered.map((l) => l.date)).size;
    const totalEmployeeDaysWorked = new Set(filtered.map((l) => `${l.user_id}_${l.date}`)).size;

    // Staff breakdown summary for multi-day or monthly reports
    const staffSummaryMap = new Map<string, {
      userId: string;
      name: string;
      code: string;
      department: string;
      branch: string;
      daysAttended: Set<string>;
      totalHours: number;
      lateCount: number;
      halfDayCount: number;
      wfhCount: number;
      bioCount: number;
      manualCount: number;
    }>();

    for (const log of filtered) {
      if (!staffSummaryMap.has(log.user_id)) {
        staffSummaryMap.set(log.user_id, {
          userId: log.user_id,
          name: log.employee_name,
          code: log.employee_code,
          department: log.department,
          branch: log.branch_name,
          daysAttended: new Set<string>(),
          totalHours: 0,
          lateCount: 0,
          halfDayCount: 0,
          wfhCount: 0,
          bioCount: 0,
          manualCount: 0,
        });
      }
      const emp = staffSummaryMap.get(log.user_id)!;
      emp.daysAttended.add(log.date);
      emp.totalHours += Number(log.hours) || 0;
      if (log.status === "late") emp.lateCount++;
      if (log.status === "half_day" || log.status === "half day") emp.halfDayCount++;
      if (log.is_wfh) emp.wfhCount++;
      if (log.is_biometric) emp.bioCount++;
      if (log.is_manual) emp.manualCount++;
    }

    const staffSummaryList = Array.from(staffSummaryMap.values()).sort((a, b) =>
      a.name.localeCompare(b.name)
    );

    const docDateRef = startDate === endDate
      ? startDate.replace(/-/g, "")
      : `${startDate.replace(/-/g, "")}_${endDate.replace(/-/g, "")}`;
    const docRef = `MOB-ATT-${docDateRef}-${Math.floor(1000 + Math.random() * 9000)}`;

    const dateRangeLabel = startDate === endDate
      ? startDate
      : `${startDate} to ${endDate}`;

    const htmlContent = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${companyLegalName || companyName} — Official Attendance Register (${dateRangeLabel})</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@600;700;800&display=swap" rel="stylesheet">
  <style>
    @media print {
      @page { size: A4 landscape; margin: 8mm; }
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #ffffff !important; padding: 0 !important; }
      .no-print { display: none !important; }
      .report-card { box-shadow: none !important; border: none !important; padding: 0 !important; max-width: 100% !important; }
      table { page-break-inside: auto; }
      tr { page-break-inside: avoid; page-break-after: auto; }
      .page-break { page-break-before: always; }
    }
    
    * { box-sizing: border-box; }
    body { font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; color: #0f172a; margin: 0; padding: 20px; background: #f8fafc; font-size: 11px; }
    .report-card { background: #ffffff; max-width: 297mm; margin: 0 auto; padding: 26px; border-radius: 16px; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06); border: 1px solid #e2e8f0; }
    
    /* Top Action Bar (hidden on print) */
    .action-bar { display: flex; justify-content: space-between; align-items: center; background: #0f172a; color: #fff; padding: 12px 20px; border-radius: 12px; margin-bottom: 20px; box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
    .action-btn { background: #2563eb; color: #fff; border: none; padding: 8px 16px; border-radius: 8px; font-weight: 700; font-size: 11px; cursor: pointer; display: inline-flex; align-items: center; gap: 6px; text-decoration: none; transition: 0.2s; }
    .action-btn:hover { background: #1d4ed8; }
    .action-btn.secondary { background: #334155; }
    .action-btn.secondary:hover { background: #475569; }
    .action-btn.success { background: #059669; }
    .action-btn.success:hover { background: #047857; }
    .action-btn.excel { background: #0d9488; }
    .action-btn.excel:hover { background: #0f766e; }

    /* Header */
    .brand-header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 16px; border-bottom: 2px solid #e2e8f0; margin-bottom: 16px; }
    .brand-title { font-size: 22px; font-weight: 900; letter-spacing: -0.5px; color: #0f172a; }
    .brand-title span { color: #2563eb; }
    .brand-sub { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.8px; margin-top: 2px; }
    .doc-meta { text-align: right; }
    .doc-badge { display: inline-block; background: #0f172a; color: #38bdf8; font-family: 'JetBrains Mono', monospace; font-weight: 800; font-size: 10px; padding: 4px 10px; border-radius: 6px; margin-bottom: 4px; }
    .doc-date { font-size: 11px; font-weight: 700; color: #334155; }

    /* Hero Banner */
    .hero-banner { background: linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0f172a 100%); color: #fff; padding: 16px 20px; border-radius: 12px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; }
    .hero-banner h1 { margin: 0; font-size: 17px; font-weight: 900; }
    .hero-banner p { margin: 3px 0 0 0; font-size: 10px; color: #94a3b8; }
    .seal-pill { background: rgba(56, 189, 248, 0.15); color: #38bdf8; padding: 4px 10px; border-radius: 999px; font-size: 9px; font-weight: 800; text-transform: uppercase; border: 1px solid rgba(56, 189, 248, 0.3); }

    /* Summary Stats Grid */
    .stats-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; margin-bottom: 16px; }
    .stat-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; }
    .stat-card.blue { background: #eff6ff; border-color: #bfdbfe; }
    .stat-card.emerald { background: #ecfdf5; border-color: #a7f3d0; }
    .stat-card.indigo { background: #eef2ff; border-color: #c7d2fe; }
    .stat-card.purple { background: #faf5ff; border-color: #e9d5ff; }
    .stat-label { font-size: 9px; font-weight: 800; text-transform: uppercase; color: #64748b; letter-spacing: 0.5px; margin-bottom: 4px; display: block; }
    .stat-card.blue .stat-label { color: #1e40af; }
    .stat-card.emerald .stat-label { color: #065f46; }
    .stat-value { font-family: 'JetBrains Mono', monospace; font-size: 16px; font-weight: 900; color: #0f172a; line-height: 1; }
    .stat-sub { font-size: 9px; color: #64748b; margin-top: 3px; font-weight: 600; }

    /* Table */
    .section-title { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; color: #1e293b; margin: 16px 0 8px 0; display: flex; align-items: center; justify-content: space-between; }
    .table-wrapper { border: 1px solid #cbd5e1; border-radius: 10px; overflow: hidden; margin-bottom: 18px; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    th { background: #0f172a; color: #ffffff; padding: 8px 10px; text-align: left; font-size: 8.5px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.6px; }
    td { padding: 7px 10px; border-bottom: 1px solid #f1f5f9; vertical-align: middle; }
    tr:nth-child(even) td { background: #fafafa; }
    tr:hover td { background: #f1f5f9; }
    
    .emp-name { font-weight: 800; color: #0f172a; }
    .emp-meta { font-size: 8.5px; color: #64748b; font-weight: 500; }
    .branch-pill { display: inline-block; background: #e0f2fe; color: #0369a1; padding: 2px 6px; border-radius: 4px; font-weight: 700; font-size: 8.5px; border: 1px solid #bae6fd; }
    .date-badge { display: inline-block; font-family: 'JetBrains Mono', monospace; font-weight: 800; font-size: 9.5px; color: #0f172a; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; border: 1px solid #e2e8f0; }
    .time-val { font-family: 'JetBrains Mono', monospace; font-weight: 800; font-size: 10px; color: #0f172a; }
    .hours-badge { font-family: 'JetBrains Mono', monospace; font-weight: 900; color: #0f172a; background: #f1f5f9; padding: 2px 6px; border-radius: 4px; border: 1px solid #e2e8f0; }
    
    .status-pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-weight: 800; font-size: 8px; text-transform: uppercase; }
    .status-pill.present { background: #dcfce7; color: #15803d; border: 1px solid #86efac; }
    .status-pill.late { background: #fef3c7; color: #b45309; border: 1px solid #fde68a; }
    .status-pill.half-day { background: #fee2e2; color: #b91c1c; border: 1px solid #fca5a5; }
    .status-pill.active { background: #dbeafe; color: #1d4ed8; border: 1px solid #93c5fd; }

    .source-tag { font-size: 8.5px; font-weight: 700; color: #475569; display: flex; align-items: center; gap: 4px; }
    .source-tag.bio { color: #047857; }
    .source-tag.manual { color: #7c3aed; }
    .source-tag.wfh { color: #0284c7; }

    /* Sign-off Seal Footer */
    .signoff-section { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; padding-top: 18px; margin-top: 10px; border-top: 1px dashed #cbd5e1; }
    .sign-box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; background: #f8fafc; }
    .sign-title { font-size: 9px; font-weight: 800; text-transform: uppercase; color: #64748b; margin-bottom: 26px; }
    .sign-line { border-bottom: 1px solid #94a3b8; width: 100%; margin-bottom: 4px; }
    .sign-caption { font-size: 8.5px; color: #64748b; font-weight: 600; }

    .footer-note { margin-top: 16px; text-align: center; font-size: 9px; color: #94a3b8; font-weight: 500; }
  </style>
</head>
<body>

  <!-- No-Print Action Bar -->
  <div class="action-bar no-print">
    <div>
      <span style="font-weight: 800; font-size: 13px;">Official Attendance Register — ${periodHeading}</span>
      <span style="font-size: 11px; color: #94a3b8; margin-left: 10px;">${totalLogged} Records · ${uniqueEmployees} Unique Staff</span>
    </div>
    <div style="display: flex; gap: 8px;">
      <a class="action-btn excel" href="?${new URLSearchParams({ ...Object.fromEntries(searchParams.entries()), format: "csv" }).toString()}">
        📊 Export to Excel (CSV)
      </a>
      <button class="action-btn success" onclick="window.print()">
        🖨️ Print Attendance Sheet
      </button>
      <button class="action-btn" onclick="window.print()">
        📥 Save / Download PDF
      </button>
      <button class="action-btn secondary" onclick="window.close(); if(!window.closed) history.back();">
        ✕ Close
      </button>
    </div>
  </div>

  <div class="report-card">
    <!-- Brand Header -->
    <div class="brand-header">
      <div style="display: flex; align-items: center; gap: 16px;">
        ${companyLogoUrl ? `<img src="${companyLogoUrl}" alt="${companyName}" style="height: 54px; max-width: 150px; object-fit: contain; border-radius: 8px; background: #ffffff; padding: 2px; border: 1px solid #e2e8f0;" />` : ""}
        <div>
          <div class="brand-title">${companyLegalName || companyName} <span>Attendance Register</span></div>
          <div class="brand-sub">Enterprise Biometric Audit Registry &amp; Verified Time-Sheet</div>
          ${companyAddress ? `<div style="font-size: 9px; color: #64748b; margin-top: 2px; font-weight: 500;">📍 ${companyAddress} ${companyPhone ? `• 📞 ${companyPhone}` : ""}</div>` : ""}
        </div>
      </div>
      <div class="doc-meta">
        <div class="doc-badge">${docRef}</div>
        <div class="doc-date">Period: <strong>${dateRangeLabel}</strong></div>
        <div style="font-size: 9px; color: #64748b; margin-top: 2px;">Generated: ${new Date().toLocaleString("en-GB")}</div>
      </div>
    </div>

    <!-- Hero Banner -->
    <div class="hero-banner">
      <div>
        <h1>${reportMode === "month" ? "Official Monthly Attendance & Biometric Audit Register" : reportMode === "range" ? "Periodic Multi-Branch Attendance & Biometric Audit Register" : "Daily Multi-Branch Attendance & Biometric Audit Log"}</h1>
        <p>${periodSub}. Verified cross-branch biometric punches, mobile timestamps, and shift logs.</p>
      </div>
      <div>
        <span class="seal-pill">✓ Verified Official Register</span>
      </div>
    </div>

    <!-- Summary Metrics Grid -->
    <div class="stats-grid">
      <div class="stat-card blue">
        <span class="stat-label">Shift Records</span>
        <div class="stat-value">${totalLogged}</div>
        <div class="stat-sub">${uniqueEmployees} Active Staff Members</div>
      </div>
      <div class="stat-card emerald">
        <span class="stat-label">Biometric Punches</span>
        <div class="stat-value">${biometricCount}</div>
        <div class="stat-sub">Hardware Terminal</div>
      </div>
      <div class="stat-card indigo">
        <span class="stat-label">WFH Active</span>
        <div class="stat-value">${wfhCount}</div>
        <div class="stat-sub">Remote Check-Ins</div>
      </div>
      <div class="stat-card purple">
        <span class="stat-label">Manual Overrides</span>
        <div class="stat-value">${manualCount}</div>
        <div class="stat-sub">HR Marked</div>
      </div>
      <div class="stat-card emerald">
        <span class="stat-label">Days Worked</span>
        <div class="stat-value">${uniqueDaysWorked} Days</div>
        <div class="stat-sub">${totalEmployeeDaysWorked} Staff-Days Logged</div>
      </div>
      <div class="stat-card">
        <span class="stat-label">Report Scope</span>
        <div class="stat-value" style="font-size: 13px;">${branchFilter === "all" ? "ALL BRANCHES" : branchFilter}</div>
        <div class="stat-sub">${typeFilter === "all" ? "All Methods" : typeFilter.toUpperCase()}</div>
      </div>
    </div>

    <!-- Executive Staff Monthly Attendance Summary (rendered for month or custom date range) -->
    ${reportMode !== "single" && staffSummaryList.length > 0 ? `
      <div class="section-title">
        <span>Executive Staff Attendance &amp; Days Worked Summary</span>
        <span style="font-size: 9px; color: #64748b; font-weight: 600;">${staffSummaryList.length} Employees Active in Period</span>
      </div>
      <div class="table-wrapper" style="margin-bottom: 22px;">
        <table>
          <thead>
            <tr>
              <th style="width: 28px;">#</th>
              <th>Employee Name &amp; Code</th>
              <th>Department</th>
              <th>Branch</th>
              <th style="text-align: center;">Days Worked</th>
              <th style="text-align: center;">Biometric / Terminal</th>
              <th style="text-align: center;">Manual HR</th>
              <th style="text-align: center;">WFH</th>
              <th style="text-align: center;">Late</th>
              <th style="text-align: center;">Half Day</th>
            </tr>
          </thead>
          <tbody>
            ${staffSummaryList.map((emp, idx) => {
              const daysCount = emp.daysAttended.size;
              return `
                <tr>
                  <td style="font-family: 'JetBrains Mono', monospace; font-size: 9px; color: #94a3b8; font-weight: 700;">${idx + 1}</td>
                  <td>
                    <div class="emp-name">${emp.name}</div>
                    <div class="emp-meta">${emp.code || "—"}</div>
                  </td>
                  <td><div style="font-weight: 700; color: #1e293b;">${emp.department}</div></td>
                  <td><span class="branch-pill">📍 ${emp.branch}</span></td>
                  <td style="text-align: center; font-family: 'JetBrains Mono', monospace; font-weight: 900; color: #059669; font-size: 11px;">${daysCount} ${daysCount === 1 ? 'day' : 'days'}</td>
                  <td style="text-align: center; font-family: 'JetBrains Mono', monospace; font-weight: 700; color: ${emp.bioCount > 0 ? '#059669' : '#94a3b8'};">${emp.bioCount}</td>
                  <td style="text-align: center; font-family: 'JetBrains Mono', monospace; font-weight: 700; color: ${emp.manualCount > 0 ? '#d97706' : '#94a3b8'};">${emp.manualCount > 0 ? `✍️ ${emp.manualCount}` : '0'}</td>
                  <td style="text-align: center; font-family: 'JetBrains Mono', monospace; font-weight: 700; color: ${emp.wfhCount > 0 ? '#0284c7' : '#94a3b8'};">${emp.wfhCount}</td>
                  <td style="text-align: center; font-family: 'JetBrains Mono', monospace; font-weight: 700; color: ${emp.lateCount > 0 ? '#d97706' : '#94a3b8'};">${emp.lateCount}</td>
                  <td style="text-align: center; font-family: 'JetBrains Mono', monospace; font-weight: 700; color: ${emp.halfDayCount > 0 ? '#b91c1c' : '#94a3b8'};">${emp.halfDayCount}</td>
                </tr>
              `;
            }).join("")}
          </tbody>
        </table>
      </div>
    ` : ""}

    <!-- Detailed Shift Log Table -->
    <div class="section-title">
      <span>Detailed Employee Attendance &amp; Punch Times</span>
      <span style="font-size: 9px; color: #64748b; font-weight: 600;">Shift Punch Records (Date &amp; Time Log)</span>
    </div>
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th style="width: 28px;">#</th>
            ${reportMode !== "single" ? '<th style="width: 90px;">Date</th>' : ''}
            <th>Employee Name &amp; Code</th>
            <th>Department &amp; Title</th>
            <th>Branch / Location</th>
            <th>Check-In Time</th>
            <th>Check-Out Time</th>
            <th>Shift Status</th>
            <th>Source &amp; Method</th>
            <th>Remarks / Notes</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.length === 0 ? `
            <tr>
              <td colspan="${reportMode !== "single" ? 10 : 9}" style="text-align: center; padding: 24px; color: #64748b; font-weight: 600;">
                No employee attendance records found for the period ${dateRangeLabel} matching the specified criteria.
              </td>
            </tr>
          ` : filtered.map((log, idx) => {
            let statusPillClass = "present";
            if (log.status === "late") statusPillClass = "late";
            else if (log.status === "half_day" || log.status === "half day") statusPillClass = "half-day";
            else if (log.is_active) statusPillClass = "active";

            let sourceClass = "source-tag";
            if (log.is_biometric) sourceClass += " bio";
            else if (log.is_manual) sourceClass += " manual";
            else if (log.is_wfh) sourceClass += " wfh";

            const dateObj = new Date(log.date);
            const dayName = isNaN(dateObj.getTime()) ? "" : dateObj.toLocaleDateString("en-US", { weekday: "short" });

            return `
              <tr>
                <td style="font-family: 'JetBrains Mono', monospace; font-size: 9px; color: #94a3b8; font-weight: 700;">${idx + 1}</td>
                ${reportMode !== "single" ? `
                  <td>
                    <span class="date-badge">${log.date}</span>
                    <div style="font-size: 8.5px; color: #64748b; font-weight: 600; margin-top: 1px;">${dayName}</div>
                  </td>
                ` : ''}
                <td>
                  <div class="emp-name">${log.employee_name}</div>
                  <div class="emp-meta">${log.employee_code || "—"} · ${log.employee_email}</div>
                </td>
                <td>
                  <div style="font-weight: 700; color: #1e293b;">${log.department}</div>
                  <div class="emp-meta">${log.title}</div>
                </td>
                <td>
                  <span class="branch-pill">📍 ${log.branch_name}</span>
                </td>
                <td>
                  <span class="time-val" style="color: #059669; font-weight: 800;">${log.check_in ? formatTimeDisplay(log.check_in) : "—"}</span>
                </td>
                <td>
                  <span class="time-val">${
                    log.check_out
                      ? (log.check_out === "17:15" ? "05:15 PM (Auto End)" : formatTimeDisplay(log.check_out))
                      : (log.is_active ? '<span style="color: #2563eb; font-weight: 800;">● Active Shift</span>' : "Pending")
                  }</span>
                </td>
                <td>
                  <span class="status-pill ${statusPillClass}">${(log.status || (log.is_active ? "In Shift" : "Present")).replace("_", " ")}</span>
                </td>
                <td>
                  <span class="${sourceClass}">${log.source}</span>
                </td>
                <td style="font-size: 9px; color: #64748b; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">
                  ${log.notes || "Standard Shift"}
                </td>
              </tr>
            `;
          }).join("")}
        </tbody>
      </table>
    </div>

    <!-- Official Sign-off Seal Blocks -->
    <div class="signoff-section">
      <div class="sign-box">
        <div class="sign-title">Prepared By (HR Administrator / Officer)</div>
        <div class="sign-line"></div>
        <div class="sign-caption">Signature &amp; Date: ____________________</div>
      </div>
      <div class="sign-box">
        <div class="sign-title">Verified By (Operations / Branch Manager)</div>
        <div class="sign-line"></div>
        <div class="sign-caption">Signature &amp; Date: ____________________</div>
      </div>
      <div class="sign-box">
        <div class="sign-title">Approved By (HR Director / Head of People)</div>
        <div class="sign-line"></div>
        <div class="sign-caption">Signature &amp; Official Stamp: ____________</div>
      </div>
    </div>

    <div class="footer-note">
      This is a computer-generated official attendance document from ${companyLegalName || companyName}. Document Reference: ${docRef} • Confidential HR Record
    </div>
  </div>

  <script>
    // If opened with ?auto=print in query params, automatically trigger print
    if (new URLSearchParams(window.location.search).get('auto') === 'print') {
      window.addEventListener('load', () => {
        setTimeout(() => window.print(), 350);
      });
    }
  </script>
</body>
</html>
    `;

    return new NextResponse(htmlContent, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err: any) {
    console.error("Attendance PDF route error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
