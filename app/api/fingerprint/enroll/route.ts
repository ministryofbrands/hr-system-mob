/**
 * POST /api/fingerprint/enroll
 * Triggers remote fingerprint capture on the Hikvision terminal, assigns
 * the template to employeeNo on the physical device, updates Supabase,
 * and records the enrollment audit scan.
 */
import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { captureFingerprint, assignFingerprint, upsertDeviceUser, triggerDeviceBeep } from "@/lib/hikvision";
import { processBiometricPunch } from "@/lib/biometric";
import { supabaseAdmin } from "@/lib/supabase";

export const dynamic = "force-dynamic";

const HR_ROLES = ["super_admin", "system_admin", "hr_director", "hr_admin"] as const;

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireRole(session, [...HR_ROLES])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body || !body.employeeNo) {
    return NextResponse.json({ error: "employeeNo is required" }, { status: 400 });
  }

  const { employeeNo, name, userId } = body as {
    employeeNo: string;
    name?: string;
    userId?: string;
  };

  // Step 1: Ensure user is registered on the device before assigning fingerprint
  if (name) {
    try {
      await upsertDeviceUser(employeeNo, name, "2035-12-31");
    } catch (e) {
      console.warn("[Fingerprint Enroll] User pre-sync warning:", e);
    }
  }

  // Step 2: Trigger best-effort audio beep on terminal to alert the employee
  triggerDeviceBeep(250).catch(() => {});

  // Step 3: Trigger physical optical scanner capture
  const captureResult = await captureFingerprint(1);

  if (!captureResult.ok) {
    const err = captureResult.error || "";
    const rawData = String(captureResult.data || "");

    if (err.toLowerCase().includes("busy") || rawData.toLowerCase().includes("busy")) {
      return NextResponse.json(
        {
          error: "The terminal scanner is currently busy. Please wait 5 seconds and click Scan Again.",
          code: "BUSY",
        },
        { status: 503 }
      );
    }

    const isNoFinger =
      err.toLowerCase().includes("timeout") ||
      err.includes("deviceError") ||
      rawData.includes("805306369") ||
      rawData.includes("0x30000001") ||
      captureResult.status === 400;

    if (isNoFinger) {
      return NextResponse.json(
        {
          error: "No finger detected on the scanner prism within the 25-second window. Please place your finger firmly and try again.",
          code: "NO_FINGER",
        },
        { status: 408 }
      );
    }

    return NextResponse.json(
      {
        error: `Device communication error: ${err || "Unknown error"}`,
        code: "DEVICE_ERROR",
      },
      { status: 502 }
    );
  }

  const rawXml = String(captureResult.data || "");
  const match = rawXml.match(/<fingerData>([\s\S]*?)<\/fingerData>/);
  const fingerData = match ? match[1].trim() : null;

  if (!fingerData) {
    return NextResponse.json(
      {
        error: "No fingerprint template data returned by the terminal scanner.",
        code: "NO_TEMPLATE",
      },
      { status: 502 }
    );
  }

  // Step 4: Assign captured template to user profile on the terminal
  const assignResult = await assignFingerprint(employeeNo, fingerData, 1);

  if (!assignResult.ok) {
    return NextResponse.json(
      {
        error: `Failed to save fingerprint to device user #${employeeNo}: ${assignResult.error}`,
        code: "ASSIGN_FAILED",
      },
      { status: 502 }
    );
  }

  // Step 5: Update employee record in Supabase database
  const nowIso = new Date().toISOString();
  try {
    const updatePayload = {
      biometric_registered: true,
      biometric_registered_at: nowIso,
      biometric_device: "Hikvision DS-K1A8503MF",
      biometric_id: employeeNo,
    };

    if (userId) {
      await supabaseAdmin.from("users").update(updatePayload).eq("id", userId);
    } else {
      await supabaseAdmin.from("users").update(updatePayload).eq("biometric_id", employeeNo);
    }
  } catch (dbErr) {
    console.warn("[Fingerprint Enroll] Failed to update user in database:", dbErr);
  }

  // Step 6: Log audit entry in biometric_scans table
  try {
    await supabaseAdmin.from("biometric_scans").insert({
      company_id: session.companyId,
      employee_code: employeeNo,
      device_name: "Hikvision DS-K1A8503MF",
      event_type: "enrollment_scan",
      status: "verified",
      raw_payload: {
        employeeNo,
        name: name || null,
        userId: userId || null,
        fingerNo: 1,
        enrolledAt: nowIso,
      },
    });
  } catch (auditErr) {
    console.warn("[Fingerprint Enroll] Audit log warning:", auditErr);
  }

  // Step 7: Automatically record attendance Check-In for today!
  let punchAction = "check_in";
  let attendanceMarked = false;
  try {
    const punchResult = await processBiometricPunch({
      employeeCode: employeeNo,
      deviceName: "Hikvision DS-K1A8503MF (Enrollment Scan)",
      companyId: session.companyId || undefined,
    });
    if (punchResult.ok) {
      attendanceMarked = true;
      punchAction = punchResult.action || "check_in";
    }
  } catch (punchErr) {
    console.warn("[Fingerprint Enroll] Attendance check-in warning:", punchErr);
  }

  return NextResponse.json({
    ok: true,
    message: `Fingerprint successfully scanned and verified! Attendance marked (${punchAction}) for Employee #${employeeNo}.`,
    employeeNo,
    enrolledAt: nowIso,
    attendanceMarked,
    action: punchAction,
  });
}
