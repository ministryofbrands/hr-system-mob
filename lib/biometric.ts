import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate, getColomboTime, calculateHoursWorked, formatTimeDisplay } from "@/lib/time";
import { notifyRoles } from "@/lib/notify";
import { pushEvent } from "@/lib/events";
import { recordBiometricScan } from "@/lib/biometric-enrollment";

export type BiometricPunchResult = {
  ok: boolean;
  action?: "check_in" | "check_out" | "already_recorded";
  status?: string;
  attendanceId?: string;
  employee?: {
    id: string;
    name: string;
    employee_code: string;
    department?: string;
    branch_name?: string;
    company_id?: string;
  };
  punchTime?: string;
  punchDate?: string;
  hours?: number;
  error?: string;
};

export type BiometricPunchEvent = {
  id: string;
  userId: string;
  employeeName: string;
  employeeCode: string;
  department: string;
  role: string;
  photoUrl?: string | null;
  action: "check_in" | "check_out" | "already_recorded";
  status: string;
  time: string;
  timeDisplay: string;
  date: string;
  deviceName: string;
  branchName: string;
  hours?: number;
  companyId?: string;
  timestamp: string;
};

export type ProcessPunchOptions = {
  employeeCode: string;
  deviceName?: string;
  deviceIp?: string;
  branchName?: string;
  verifyMode?: string;
  customTime?: string;
  customDate?: string;
  companyId?: string;
};

/**
 * Core engine for processing hardware biometric scans (Hikvision, ZKTeco, etc.).
 * Maps the device User ID to the employee, evaluates shift rules, records attendance,
 * and broadcasts an instant real-time live popup event to all online administrators.
 */
export async function processBiometricPunch(options: ProcessPunchOptions): Promise<BiometricPunchResult> {
  const { employeeCode, deviceName = "Hikvision Wi-Fi Terminal", branchName, customTime, customDate, companyId } = options;

  if (!employeeCode || !employeeCode.trim()) {
    return { ok: false, error: "Missing employee code / user ID" };
  }

  const cleanCode = employeeCode.trim();

  // 1. Find employee by employee_code (with fallback for numeric vs prefix variants)
  let userQuery = supabaseAdmin
    .from("users")
    .select("id, name, employee_code, department, role, branch_name, company_id, account_status, avatar_url")
    .eq("account_status", "active");

  if (companyId) {
    userQuery = userQuery.eq("company_id", companyId);
  }

  // 1. Exact match first (e.g. employee_code == "1001" or "MV-1001")
  let { data: matchingUsers } = await userQuery.eq("employee_code", cleanCode);

  // 2. If not found and is numeric (e.g. machine sends "1001", "1002", or "1"), match by numeric suffix
  if (!matchingUsers || matchingUsers.length === 0) {
    const isNum = /^\d+$/.test(cleanCode);
    if (isNum) {
      const num = parseInt(cleanCode, 10);
      const paddedNum3 = cleanCode.padStart(3, "0");
      const num1000 = String(1000 + num); // e.g. 1 -> 1001

      const fallbackQuery = supabaseAdmin
        .from("users")
        .select("id, name, employee_code, department, role, branch_name, company_id, account_status, avatar_url")
        .eq("account_status", "active");

      if (companyId) {
        fallbackQuery.eq("company_id", companyId);
      }

      const { data: fallbackUsers } = await fallbackQuery
        .or(`employee_code.ilike.%-${cleanCode},employee_code.ilike.%-${paddedNum3},employee_code.ilike.%-${num1000},employee_code.ilike.%${cleanCode}%,employee_code.eq.${cleanCode}`);

      if (fallbackUsers && fallbackUsers.length > 0) {
        matchingUsers = fallbackUsers;
      }
    }
  }

  const user = matchingUsers?.[0];

  // Record this hardware scan in the live buffer and broadcast enrollment event
  await recordBiometricScan(cleanCode, {
    deviceName,
    deviceIp: options.deviceIp,
    customTime,
    customDate,
    companyId,
    status: user ? "VERIFIED" : "CAPTURED",
  });

  if (!user) {
    // Unassigned employee scan: capture as hardware enrollment scan during onboarding
    const punchDate = customDate || getColomboDate();
    const punchTime = customTime || getColomboTime();
    return {
      ok: true,
      action: "already_recorded",
      status: "ENROLLMENT_CAPTURED",
      punchTime,
      punchDate,
      employee: {
        id: "pending_enrollment",
        name: `Enroll ID #${cleanCode}`,
        employee_code: cleanCode,
        branch_name: branchName,
        company_id: companyId,
      },
      error: undefined,
    };
  }

  // 2. Determine punch date and time (Colombo Timezone UTC+5:30)
  const punchDate = customDate || getColomboDate();
  const punchTime = customTime || getColomboTime(); // "HH:mm"

  // 3. Check existing attendance record for today
  const { data: existing } = await supabaseAdmin
    .from("attendance")
    .select("*")
    .eq("user_id", user.id)
    .eq("date", punchDate)
    .maybeSingle();

  let action: "check_in" | "check_out" | "already_recorded" = "check_in";
  let finalStatus = "Present";
  let hoursWorked = 0;
  let attendanceId = existing?.id;

  if (!existing || !existing.check_in) {
    // -------------------------------------------------------------
    // SCENARIO 1: FIRST PUNCH OF THE DAY -> CHECK-IN (24/7 UNLOCKED)
    // -------------------------------------------------------------
    action = "check_in";
    if (punchTime <= "09:15") {
      finalStatus = "Present";
    } else if (punchTime <= "09:30") {
      finalStatus = "Late";
    } else {
      finalStatus = "Present";
    }

    if (existing) {
      // Update existing placeholder
      const { data: updated, error: updateErr } = await supabaseAdmin
        .from("attendance")
        .update({
          check_in: punchTime,
          status: finalStatus,
          company_id: existing.company_id || user.company_id,
          notes: `[Physical Biometric Punch: ${deviceName}] Check-In verified at ${punchTime} (${finalStatus})`,
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .select()
        .single();

      if (updateErr) return { ok: false, error: "Failed to record biometric check-in" };
      attendanceId = updated.id;
    } else {
      // Insert new record
      const { data: inserted, error: insertErr } = await supabaseAdmin
        .from("attendance")
        .insert({
          user_id: user.id,
          company_id: user.company_id,
          date: punchDate,
          check_in: punchTime,
          status: finalStatus,
          hours: 0,
          wfh_mode: false,
          notes: `[Physical Biometric Punch: ${deviceName}] Check-In verified at ${punchTime} (${finalStatus})`,
        })
        .select()
        .single();

      if (insertErr) return { ok: false, error: "Failed to insert biometric check-in record" };
      attendanceId = inserted.id;
    }
  } else {
    // -------------------------------------------------------------
    // SCENARIO 2: EMPLOYEE ALREADY CHECKED IN -> CHECK-OUT (OR RE-PUNCH)
    // -------------------------------------------------------------
    action = "check_out";
    hoursWorked = calculateHoursWorked(existing.check_in, punchTime);
    finalStatus = existing.status || "Present";

    const prevNotes = existing.notes ? `${existing.notes} | ` : "";
    const checkoutNote = `[Physical Biometric Punch: ${deviceName}] Check-Out verified at ${punchTime} (${hoursWorked} hrs)`;

    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("attendance")
      .update({
        check_out: punchTime,
        hours: hoursWorked,
        company_id: existing.company_id || user.company_id,
        notes: `${prevNotes}${checkoutNote}`,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id)
      .select()
      .single();

    if (updateErr) return { ok: false, error: "Failed to record biometric check-out" };
    attendanceId = updated.id;
  }

  // 4. Construct live event payload for real-time popup
  const punchEvent: BiometricPunchEvent = {
    id: crypto.randomUUID(),
    userId: user.id,
    employeeName: user.name,
    employeeCode: user.employee_code || cleanCode,
    department: user.department || "Operations",
    role: user.role,
    photoUrl: (user as any).avatar_url || null,
    action,
    status: finalStatus,
    time: punchTime,
    timeDisplay: formatTimeDisplay(punchTime),
    date: punchDate,
    deviceName,
    branchName: branchName || user.branch_name || "Headquarters",
    hours: hoursWorked,
    companyId: user.company_id,
    timestamp: new Date().toISOString(),
  };

  // 5. Broadcast to all active Administrators & Super Admins
  try {
    let adminQuery = supabaseAdmin
      .from("users")
      .select("id, role, company_id")
      .in("role", ["super_admin", "system_admin", "hr_director", "hr_admin"])
      .eq("account_status", "active");

    if (user.company_id) {
      adminQuery = adminQuery.or(`company_id.eq.${user.company_id},and(company_id.is.null,role.eq.super_admin)`);
    }

    const { data: admins } = await adminQuery;
    if (admins && admins.length > 0) {
      for (const adm of admins) {
        pushEvent(adm.id, {
          type: "biometric_punch",
          data: punchEvent,
        });
      }
    }

    // Also persist in notifications table so it appears in notification tray
    const actionLabel = action === "check_in" ? "Check-In" : "Check-Out";
    const notifTitle = `👆 Biometric Hardware Scan: ${user.name} (${actionLabel})`;
    const notifBody = `${user.name} (${user.employee_code || cleanCode}) verified on ${deviceName} at ${formatTimeDisplay(punchTime)}. Status: ${finalStatus}${hoursWorked > 0 ? ` (${hoursWorked} hrs)` : ""}.`;

    await notifyRoles(
      ["super_admin", "system_admin", "hr_director", "hr_admin"],
      notifTitle,
      notifBody,
      undefined,
      user.company_id
    );
  } catch (err) {
    console.error("Failed to broadcast biometric punch event:", err);
  }

  return {
    ok: true,
    action,
    status: finalStatus,
    attendanceId,
    employee: {
      id: user.id,
      name: user.name,
      employee_code: user.employee_code || cleanCode,
      department: user.department,
      branch_name: user.branch_name,
      company_id: user.company_id,
    },
    punchTime,
    punchDate,
    hours: hoursWorked,
  };
}
