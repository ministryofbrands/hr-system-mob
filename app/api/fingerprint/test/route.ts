import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { deviceInfo, syncDeviceTime } from "@/lib/hikvision";

export const dynamic = "force-dynamic";

const HR_ROLES = ["super_admin", "system_admin", "hr_director", "hr_admin"] as const;

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireRole(session, [...HR_ROLES])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  syncDeviceTime().catch((err) => console.error("Failed to sync device time:", err));

  const result = await deviceInfo();
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 502 });
  }
  return NextResponse.json({ ok: true, device: result.data });
}
