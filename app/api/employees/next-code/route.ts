import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getNextEmployeeCodeDetails } from "@/lib/employee-code";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const companyId = session.companyId;
  if (!companyId) {
    return NextResponse.json({ employeeCode: "MOB-1001", biometricId: "1001" });
  }

  const details = await getNextEmployeeCodeDetails(companyId);
  return NextResponse.json({
    employeeCode: details.employeeCode,
    biometricId: details.biometricId,
    prefix: details.prefix,
  });
}
