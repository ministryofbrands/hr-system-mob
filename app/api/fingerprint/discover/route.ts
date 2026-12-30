import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { discoverHikvisionIp } from "@/lib/hikvision";

export const dynamic = "force-dynamic";

const HR_ROLES = ["super_admin", "system_admin", "hr_director", "hr_admin"] as const;

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireRole(session, [...HR_ROLES])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const ip = await discoverHikvisionIp();
  if (!ip) {
    return NextResponse.json(
      { ok: false, error: "No Hikvision device found on local subnets." },
      { status: 404 }
    );
  }
  return NextResponse.json({ ok: true, ip });
}
