import { NextRequest, NextResponse } from "next/server";
import { processBiometricPunch } from "@/lib/biometric";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Universal Biometric Punch & Simulation API
 * 
 * Used by:
 * 1. Super Admin / System Admin Dashboard "Simulate Scan" testing tool
 * 2. Local Wi-Fi sync scripts polling Hikvision / ZKTeco over LAN
 * 3. USB desktop fingerprint readers
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    const body = await req.json().catch(() => ({}));

    const {
      employeeCode,
      deviceName = "Hikvision Wi-Fi Terminal",
      branchName,
      customTime,
      customDate,
      companyId = session?.companyId,
    } = body;

    if (!employeeCode) {
      return NextResponse.json(
        { error: "Employee Code / Enroll ID is required" },
        { status: 400 }
      );
    }

    const result = await processBiometricPunch({
      employeeCode: String(employeeCode),
      deviceName: String(deviceName),
      branchName: branchName ? String(branchName) : undefined,
      customTime: customTime ? String(customTime) : undefined,
      customDate: customDate ? String(customDate) : undefined,
      companyId: companyId ? String(companyId) : undefined,
    });

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: 404 });
    }

    return NextResponse.json({
      ok: true,
      message: `Biometric punch processed successfully for ${result.employee?.name}`,
      data: result,
    });
  } catch (error: any) {
    console.error("[Biometric Punch Error]:", error);
    return NextResponse.json(
      { error: error?.message || "Internal server error processing biometric punch" },
      { status: 500 }
    );
  }
}
