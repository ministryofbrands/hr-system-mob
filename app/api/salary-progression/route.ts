import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notifyRoles } from "@/lib/notify";

// GET /api/salary-progression — HR Admin/Director/Super Admin see every
// employee's salary decision history (proposed + decided). A plain
// employee only sees their own (RLS would enforce this too, but we use
// the admin client here so the join to the employee's name/department
// works, so the role check does the gating instead).
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.companyId) return NextResponse.json({ error: "Platform admins don't have salary progression records" }, { status: 400 });

  const isHr = ["hr_admin", "hr_director", "super_admin"].includes(session.role);
  let query = supabaseAdmin
    .from("salary_progression")
    .select("*, employee:users!salary_progression_user_id_fkey(name, department, title)")
    .eq("company_id", session.companyId)
    .order("created_at", { ascending: false });

  if (!isHr) query = query.eq("user_id", session.sub);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: "Could not load salary progression" }, { status: 500 });
  return NextResponse.json({ entries: data });
}

// POST /api/salary-progression — HR Admin (or HR Director/Super Admin)
// proposes a new base salary for an employee. This does NOT touch
// users.base_salary yet — it lands as pending_director_approval and only
// takes effect once an HR Director or Super Admin decides it (PATCH
// /api/salary-progression/[id]), the "fixed salary decision" step.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId, proposedSalary, changeType, reason, effectiveDate } = await req.json().catch(() => ({}));
  if (!userId || typeof proposedSalary !== "number" || proposedSalary <= 0) {
    return NextResponse.json({ error: "userId and a positive proposedSalary are required" }, { status: 400 });
  }

  const { data: employee } = await supabaseAdmin.from("users").select("id, name, base_salary, company_id").eq("id", userId).single();
  if (!employee || employee.company_id !== session!.companyId) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

  const { data: entry, error } = await supabaseAdmin
    .from("salary_progression")
    .insert({
      user_id: userId,
      previous_salary: employee.base_salary,
      proposed_salary: proposedSalary,
      change_type: changeType || "adjustment",
      reason: reason || null,
      effective_date: effectiveDate || new Date().toISOString().slice(0, 10),
      status: "pending_director_approval",
      requested_by: session!.sub,
      requested_by_name: session!.name,
    })
    .select("*")
    .single();
  if (error || !entry) return NextResponse.json({ error: "Could not create salary proposal" }, { status: 500 });

  await notifyRoles(
    ["hr_director", "super_admin"],
    "Salary decision needed",
    `${session!.name} proposed a new salary of LKR ${proposedSalary.toLocaleString()} for ${employee.name}.`,
    session!.sub,
    session!.companyId
  );

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "salary_progression.propose",
    target: employee.name,
    meta: { entryId: entry.id, proposedSalary },
  });

  return NextResponse.json({ entry });
}
