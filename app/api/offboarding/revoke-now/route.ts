import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { executeUserAccessRevocation } from "@/lib/exit-revocation-worker";
import { canApproveOffboarding } from "@/lib/permissions";

// POST /api/offboarding/revoke-now — HR Director / System Admin immediate override
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin", "system_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!canApproveOffboarding(session)) {
    return NextResponse.json({ error: "Only an HR Director or System Administrator can revoke employee access immediately" }, { status: 403 });
  }

  const { offboardingId, userId } = await req.json();
  if (!offboardingId || !userId) {
    return NextResponse.json({ error: "offboardingId and userId are required" }, { status: 400 });
  }

  const result = await executeUserAccessRevocation({
    offboardingId,
    userId,
    method: "MANUAL_IMMEDIATE",
    actorId: session!.sub,
    actorName: session!.name,
  });

  if (!result.success) {
    return NextResponse.json({ error: result.error || "Failed to execute immediate revocation" }, { status: 500 });
  }

  return NextResponse.json({
    status: "SUCCESS",
    message: "Employee access immediately revoked and all active sessions terminated.",
    result,
  });
}
