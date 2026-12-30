import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { getNextEmployeeCodeDetails } from "@/lib/employee-code";

export const dynamic = "force-dynamic";

const HR_ROLES = ["super_admin", "system_admin", "hr_director", "hr_admin"] as const;

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!requireRole(session, [...HR_ROLES])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const companyId = session.companyId;
  if (!companyId) {
    return NextResponse.json({ ok: true, employeeNo: "1001", biometricId: "1001" });
  }

  const details = await getNextEmployeeCodeDetails(companyId);
  return NextResponse.json({
    ok: true,
    employeeNo: details.biometricId,
    biometricId: details.biometricId,
    employeeCode: details.employeeCode,
  });
}
