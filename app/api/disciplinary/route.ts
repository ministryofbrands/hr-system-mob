import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notify } from "@/lib/notify";

// GET /api/disciplinary — HR sees every employee's record; an employee
// sees only their own.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.companyId) return NextResponse.json({ error: "Platform admins don't have disciplinary records" }, { status: 400 });

  const isHr = ["hr_admin", "hr_director", "super_admin"].includes(session.role);
  let query = supabaseAdmin
    .from("disciplinary_records")
    .select("*, employee:users!disciplinary_records_user_id_fkey(name, department)")
    .eq("company_id", session.companyId)
    .order("created_at", { ascending: false });

  if (!isHr) query = query.eq("user_id", session.sub);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Could not load disciplinary records" }, { status: 500 });
  return NextResponse.json({ records: data });
}

// POST /api/disciplinary — HR Admin/Director/Super Admin raises an issue
// against an employee, with an optional salary impact percentage that
// applies from the next payroll sync while the record is "active".
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId, issueType, severity, description, salaryImpactPercentage, effectiveFrom, effectiveUntil } = await req.json().catch(() => ({}));
  if (!userId || !issueType) {
    return NextResponse.json({ error: "userId and issueType are required" }, { status: 400 });
  }

  const { data: employee } = await supabaseAdmin.from("users").select("id, name, company_id").eq("id", userId).single();
  if (!employee || employee.company_id !== session!.companyId) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

  const { data: record, error } = await supabaseAdmin
    .from("disciplinary_records")
    .insert({
      user_id: userId,
      issue_type: issueType,
      severity: severity || "Minor",
      description: description || null,
      salary_impact_percentage: typeof salaryImpactPercentage === "number" ? salaryImpactPercentage : 0,
      effective_from: effectiveFrom || new Date().toISOString().slice(0, 10),
      effective_until: effectiveUntil || null,
      issued_by: session!.sub,
      issued_by_name: session!.name,
    })
    .select("*")
    .single();
  if (error || !record) return NextResponse.json({ error: "Could not create disciplinary record" }, { status: 500 });

  await notify(userId, "A disciplinary record was added to your file", `${issueType} (${severity || "Minor"}) — raised by ${session!.name}.`);

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "disciplinary.create",
    target: employee.name,
    meta: { recordId: record.id, issueType, severity, salaryImpactPercentage },
  });

  return NextResponse.json({ record });
}
