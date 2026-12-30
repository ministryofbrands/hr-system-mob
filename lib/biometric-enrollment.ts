import { pushEvent } from "./events";
import { supabaseAdmin } from "./supabase";
import { formatTimeDisplay, getColomboDate, getColomboTime } from "./time";
import { extractBiometricId } from "./employee-code";

export type BiometricScanRecord = {
  id: string;
  employeeCode: string; // e.g. "1002" or "MV-1002"
  biometricId: string;  // e.g. "1002"
  deviceName: string;
  deviceIp?: string;
  time: string;         // "HH:mm"
  timeDisplay: string;  // "09:30 AM"
  date: string;         // "YYYY-MM-DD"
  companyId?: string;
  status: "VERIFIED" | "CAPTURED";
  verified: boolean;
  timestamp: string;
};

// Global in-memory buffer to ensure instantaneous cross-request access in Next.js
const globalForScans = global as unknown as {
  _nexahrRecentScans?: BiometricScanRecord[];
};

if (!globalForScans._nexahrRecentScans) {
  globalForScans._nexahrRecentScans = [];
}

const recentScans: BiometricScanRecord[] = globalForScans._nexahrRecentScans;

/**
 * Records a hardware biometric scan (enrollment or punch) and broadcasts
 * it via SSE to all online administrators.
 */
export async function recordBiometricScan(
  code: string,
  options?: {
    deviceName?: string;
    deviceIp?: string;
    customTime?: string;
    customDate?: string;
    companyId?: string;
    status?: "VERIFIED" | "CAPTURED";
  }
): Promise<BiometricScanRecord> {
  const cleanCode = code.trim();
  const bioId = extractBiometricId(cleanCode);
  const time = options?.customTime || getColomboTime();
  const date = options?.customDate || getColomboDate();

  const record: BiometricScanRecord = {
    id: crypto.randomUUID(),
    employeeCode: cleanCode,
    biometricId: bioId,
    deviceName: options?.deviceName || "Hikvision DS-K1A8503MF",
    deviceIp: options?.deviceIp,
    time,
    timeDisplay: formatTimeDisplay(time),
    date,
    companyId: options?.companyId,
    status: options?.status || "VERIFIED",
    verified: true,
    timestamp: new Date().toISOString(),
  };

  // Prepend to recent scans and keep maximum 100 entries
  recentScans.unshift(record);
  if (recentScans.length > 100) {
    recentScans.length = 100;
  }

  // Broadcast to all online Administrators & Super Admins via in-process SSE bus
  try {
    let adminQuery = supabaseAdmin
      .from("users")
      .select("id, role, company_id")
      .in("role", ["super_admin", "system_admin", "hr_director", "hr_admin"])
      .eq("account_status", "active");

    if (options?.companyId) {
      adminQuery = adminQuery.or(
        `company_id.eq.${options.companyId},and(company_id.is.null,role.eq.super_admin)`
      );
    }

    const { data: admins } = await adminQuery;
    if (admins && admins.length > 0) {
      for (const adm of admins) {
        pushEvent(adm.id, {
          type: "biometric_enroll_scan",
          data: record,
        });
      }
    }
  } catch (err) {
    console.error("Failed to broadcast biometric enroll scan:", err);
  }

  return record;
}

/**
 * Checks if a scan has been recorded for the given employee code or biometric ID
 * within the specified maximum age (default: 15 minutes).
 */
export function getLatestScanForCode(
  codeOrBioId: string,
  maxAgeMs = 15 * 60 * 1000
): BiometricScanRecord | null {
  if (!codeOrBioId) return null;
  const target = codeOrBioId.trim().toLowerCase();
  const targetBio = extractBiometricId(codeOrBioId).toLowerCase();
  const now = Date.now();

  for (const scan of recentScans) {
    const scanAge = now - new Date(scan.timestamp).getTime();
    if (scanAge > maxAgeMs) continue;

    const scanCode = scan.employeeCode.toLowerCase();
    const scanBio = scan.biometricId.toLowerCase();

    if (
      scanCode === target ||
      scanBio === target ||
      scanBio === targetBio ||
      scanCode === targetBio ||
      scanCode.endsWith(`-${targetBio}`)
    ) {
      return scan;
    }
  }

  return null;
}

/**
 * Clears scans for an employee code after successful onboarding/registration.
 */
export function clearScansForCode(codeOrBioId: string): void {
  if (!codeOrBioId) return;
  const targetBio = extractBiometricId(codeOrBioId).toLowerCase();
  for (let i = recentScans.length - 1; i >= 0; i--) {
    if (recentScans[i].biometricId.toLowerCase() === targetBio) {
      recentScans.splice(i, 1);
    }
  }
}
