import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getLatestScanForCode, recordBiometricScan } from "@/lib/biometric-enrollment";

export const dynamic = "force-dynamic";

/**
 * GET /api/biometric/enroll?code=1002
 * Checks whether a physical hardware fingerprint scan has been captured
 * for this Enroll ID in the last 15 minutes.
 */
export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const code = searchParams.get("code") || searchParams.get("biometricId");

    if (!code) {
      return NextResponse.json({ error: "Missing code parameter" }, { status: 400 });
    }

    const scan = getLatestScanForCode(code);

    return NextResponse.json({
      scanned: Boolean(scan),
      scan: scan || null,
    });
  } catch (error: any) {
    console.error("[Biometric Enroll GET Error]:", error);
    return NextResponse.json(
      { error: error?.message || "Internal server error" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/biometric/enroll
 * Simulates or manually triggers a hardware fingerprint scan for testing and verification.
 * Body: { employeeCode: "1002", deviceName?: "Hikvision DS-K1A8503MF" }
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const { employeeCode, deviceName = "Hikvision DS-K1A8503MF (Test/Manual Scan)" } = body;

    if (!employeeCode) {
      return NextResponse.json({ error: "Missing employeeCode" }, { status: 400 });
    }

    const scan = await recordBiometricScan(String(employeeCode), {
      deviceName: String(deviceName),
      companyId: session.companyId || undefined,
      status: "VERIFIED",
    });

    return NextResponse.json({
      ok: true,
      message: `Hardware fingerprint scan verified for #${employeeCode}`,
      scan,
    });
  } catch (error: any) {
    console.error("[Biometric Enroll POST Error]:", error);
    return NextResponse.json(
      { error: error?.message || "Internal server error" },
      { status: 500 }
    );
  }
}
