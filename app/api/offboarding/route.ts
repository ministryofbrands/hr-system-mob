import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notify, notifyRoles } from "@/lib/notify";

// GET: HR/Admin — list every offboarding case (in progress or completed).
export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin", "system_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const targetCompanyId = url.searchParams.get("company_id") || session!.companyId;

  // Trigger background revocation processor silently for expired deadlines
  try {
    const { processPendingExitRevocations } = await import("@/lib/exit-revocation-worker");
    await processPendingExitRevocations();
  } catch {}

  let query = supabaseAdmin
    .from("offboarding")
    .select("*, employee:users!user_id(id, name, email, department, title, login_enabled, account_status, employment_status)")
    .order("created_at", { ascending: false });

  if (targetCompanyId) {
    query = query.eq("company_id", targetCompanyId);
  } else if (!session!.isPlatformAdmin) {
    return NextResponse.json({ error: "Company ID required" }, { status: 400 });
  }

  const { data: cases, error } = await query;
  if (error) return NextResponse.json({ error: "Could not load offboarding cases" }, { status: 500 });
  return NextResponse.json({ cases });
}

// POST: HR/Admin — initiate offboarding for an employee. Immediately flips
// their account_status to "offboarding", which revokes non-offboarding actions.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin", "system_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { userId, reason, lastWorkingDay } = await req.json();
  if (!userId) return NextResponse.json({ error: "userId is required" }, { status: 400 });

  const { data: employee, error: empErr } = await supabaseAdmin
    .from("users")
    .select("id, name, account_status, company_id")
    .eq("id", userId)
    .single();

  if (empErr || !employee) {
    return NextResponse.json({ error: "Employee not found" }, { status: 404 });
  }

  if (!session!.isPlatformAdmin && employee.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Employee does not belong to your company" }, { status: 403 });
  }

  if (employee.account_status !== "active") {
    return NextResponse.json({ error: `This employee is currently ${employee.account_status}, not active` }, { status: 400 });
  }

  // Prevent duplicate concurrent offboarding cases
  const { data: activeCase } = await supabaseAdmin
    .from("offboarding")
    .select("id")
    .eq("user_id", userId)
    .eq("status", "in_progress")
    .maybeSingle();

  if (activeCase) {
    return NextResponse.json({ error: "An active offboarding case already exists for this employee" }, { status: 400 });
  }

  const companyId = session!.companyId || employee.company_id;

  const { data: offboardingCase, error } = await supabaseAdmin
    .from("offboarding")
    .insert({
      user_id: userId,
      company_id: companyId,
      initiated_by: session!.sub,
      reason: reason || "",
      last_working_day: lastWorkingDay || null,
      approval_status: "pending_director_approval",
      status: "in_progress",
    })
    .select()
    .single();

  if (error) {
    console.error("Offboarding initiation error:", error);
    return NextResponse.json({ error: error.message || "Could not start offboarding" }, { status: 500 });
  }

  await supabaseAdmin.from("users").update({ account_status: "offboarding" }).eq("id", userId);
  await notify(userId, "Offboarding started", "HR has initiated your offboarding process. Reach out if you have questions.");

  // Notify approvers
  await notifyRoles(
    ["hr_director", "super_admin", "system_admin"],
    "Offboarding needs approval",
    `${session!.name} started offboarding for ${employee.name}. Review and approve when ready.`,
    session!.sub,
    companyId
  );

  await supabaseAdmin
    .from("audit_log")
    .insert({
      actor_id: session!.sub,
      actor_name: session!.name,
      action: "employee.offboard.start",
      target: userId,
      company_id: companyId,
      meta: { reason },
    });

  return NextResponse.json({ case: offboardingCase }, { status: 201 });
}
