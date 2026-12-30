import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET: HR/Admin lists all onboarding cases; Employees fetch their own case.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const isAdmin = requireRole(session, ["hr_admin", "hr_director", "super_admin"]);

  let query = supabaseAdmin
    .from("onboarding")
    .select("*, employee:users!onboarding_user_id_fkey(name, email, department, title)");

  if (isAdmin) {
    if (session.companyId) {
      query = query.eq("company_id", session.companyId);
    }
  } else {
    query = query.eq("user_id", session.sub);
  }

  const { data: cases, error } = await query.order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: "Could not load onboarding cases" }, { status: 500 });
  return NextResponse.json({ cases: cases || [] });
}

// POST: HR/Admin — manually (re)start onboarding for an employee. The
// normal path is automatic (see employees/route.ts POST and
// employees/[id]/route.ts PATCH action=approve), so this is mainly for
// edge cases: a CSV-imported employee, a rehire, or restarting a case
// that was closed too early. Idempotent — reusing it on someone who
// already has an in-progress case just returns that case instead of
// creating a duplicate.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!session!.companyId) return NextResponse.json({ error: "Platform admins can't start onboarding directly" }, { status: 400 });

  const { userId } = await req.json().catch(() => ({}));
  if (!userId) return NextResponse.json({ error: "userId is required" }, { status: 400 });

  const { data: employee } = await supabaseAdmin.from("users").select("id, name, company_id").eq("id", userId).single();
  if (!employee || employee.company_id !== session!.companyId) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

  const { data: existing } = await supabaseAdmin
    .from("onboarding")
    .select("*, employee:users!onboarding_user_id_fkey(name, email, department, title)")
    .eq("user_id", userId)
    .eq("status", "in_progress")
    .maybeSingle();
  if (existing) return NextResponse.json({ case: existing });

  const { data: onboardingCase, error } = await supabaseAdmin
    .from("onboarding")
    .insert({ user_id: userId, initiated_by: session!.sub })
    .select("*, employee:users!onboarding_user_id_fkey(name, email, department, title)")
    .single();
  if (error) return NextResponse.json({ error: "Could not start onboarding" }, { status: 500 });

  await supabaseAdmin
    .from("audit_log")
    .insert({ actor_id: session!.sub, actor_name: session!.name, action: "employee.onboard.start", target: userId });

  return NextResponse.json({ case: onboardingCase }, { status: 201 });
}
