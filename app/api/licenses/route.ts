import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/licenses — HR sees every employee's license records; an
// employee sees only their own.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.companyId) return NextResponse.json({ error: "Platform admins don't have licenses" }, { status: 400 });

  const isHr = ["hr_admin", "hr_director", "super_admin"].includes(session.role);
  let query = supabaseAdmin
    .from("employee_licenses")
    .select("*, employee:users!employee_licenses_user_id_fkey(name, department)")
    .eq("company_id", session.companyId)
    .order("expiry_date", { ascending: true, nullsFirst: false });

  if (!isHr) query = query.eq("user_id", session.sub);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Could not load licenses" }, { status: 500 });
  return NextResponse.json({ licenses: data });
}

// POST /api/licenses — HR Admin/Director/Super Admin records a license or
// certification for an employee.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId, licenseType, licenseName, licenseNumber, issuingAuthority, issueDate, expiryDate, notes } = await req
    .json()
    .catch(() => ({}));
  if (!userId || !licenseType || !licenseName) {
    return NextResponse.json({ error: "userId, licenseType, and licenseName are required" }, { status: 400 });
  }
  const { data: targetEmployee } = await supabaseAdmin.from("users").select("id, company_id").eq("id", userId).single();
  if (!targetEmployee || targetEmployee.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  const { data: license, error } = await supabaseAdmin
    .from("employee_licenses")
    .insert({
      user_id: userId,
      license_type: licenseType,
      license_name: licenseName,
      license_number: licenseNumber || null,
      issuing_authority: issuingAuthority || null,
      issue_date: issueDate || null,
      expiry_date: expiryDate || null,
      notes: notes || null,
      created_by: session!.sub,
    })
    .select("*")
    .single();
  if (error || !license) return NextResponse.json({ error: "Could not save license" }, { status: 500 });

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "license.create",
    target: userId,
    meta: { licenseId: license.id, licenseName },
  });

  return NextResponse.json({ license });
}
