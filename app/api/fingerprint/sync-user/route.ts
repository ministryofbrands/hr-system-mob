/**
 * POST /api/fingerprint/sync-user
 * Pushes an employee record to the Hikvision device (same as gym systems).
 * Body: { employeeNo, name, endDate?, action: 'upsert' | 'delete', isActive? }
 */
import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { syncMemberToDevice, deleteDeviceUser } from "@/lib/hikvision";

export const dynamic = "force-dynamic";

const HR_ROLES = ["super_admin", "system_admin", "hr_director", "hr_admin"] as const;

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireRole(session, [...HR_ROLES])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const { employeeNo, name, endDate, action, isActive } = body as {
    employeeNo: string;
    name: string;
    endDate?: string;
    action: "upsert" | "delete";
    isActive?: boolean;
  };

  if (!employeeNo) {
    return NextResponse.json({ error: "employeeNo required" }, { status: 400 });
  }

  if (action === "delete") {
    const result = await deleteDeviceUser(employeeNo);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
    return NextResponse.json({ ok: true });
  }

  if (!name) {
    return NextResponse.json({ error: "name required for upsert" }, { status: 400 });
  }

  const effectiveEnd = endDate || "2035-12-31";
  const result = await syncMemberToDevice(
    employeeNo,
    name,
    effectiveEnd,
    isActive !== false
  );
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
  return NextResponse.json({ ok: true });
}
