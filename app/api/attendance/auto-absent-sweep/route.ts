import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { sweepUnapprovedLeaveAbsences } from "@/lib/unapproved-leave-absent-sweeper";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "accountant"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const result = await sweepUnapprovedLeaveAbsences(session.companyId);
    return NextResponse.json({
      success: true,
      message: `Unapproved leave absence sweep completed! Marked ${result.count} unapproved leave dates as Absent with automatic salary deductions.`,
      result,
    });
  } catch (err: any) {
    console.error("Auto absent sweep route error:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
