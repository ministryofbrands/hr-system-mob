import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notify } from "@/lib/notify";

// PATCH /api/salary-progression/[id] — HR Director or Super Admin decides
// a pending salary proposal. Approving writes the new figure to
// users.base_salary immediately (it takes effect from the next payroll
// sync); rejecting just closes the entry out. Either way the HR Admin who
// requested it gets notified.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || (session.role !== "hr_director" && session.role !== "super_admin")) {
    return NextResponse.json({ error: "Only an HR Director or Super Admin can decide a salary change" }, { status: 403 });
  }

  const { id } = await params;
  const { decision, note } = await req.json().catch(() => ({}));
  if (decision !== "approved" && decision !== "rejected") {
    return NextResponse.json({ error: "decision must be 'approved' or 'rejected'" }, { status: 400 });
  }

  const { data: entry } = await supabaseAdmin
    .from("salary_progression")
    .select("id, user_id, proposed_salary, status, requested_by, company_id")
    .eq("id", id)
    .single();
  if (!entry) return NextResponse.json({ error: "Salary proposal not found" }, { status: 404 });
  if (!session.isPlatformAdmin && entry.company_id !== session.companyId) {
    return NextResponse.json({ error: "Salary proposal not found" }, { status: 404 });
  }
  if (entry.status !== "pending_director_approval") {
    return NextResponse.json({ error: "This proposal has already been decided" }, { status: 400 });
  }

  const { data: updated, error } = await supabaseAdmin
    .from("salary_progression")
    .update({
      status: decision,
      decided_by: session.sub,
      decided_by_name: session.name,
      decision_note: note || null,
      decided_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error || !updated) return NextResponse.json({ error: "Could not record decision" }, { status: 500 });

  if (decision === "approved") {
    await supabaseAdmin.from("users").update({ base_salary: entry.proposed_salary }).eq("id", entry.user_id);
  }

  const { data: employee } = await supabaseAdmin.from("users").select("name").eq("id", entry.user_id).single();

  if (entry.requested_by) {
    await notify(
      entry.requested_by,
      decision === "approved" ? "Salary change approved" : "Salary change rejected",
      decision === "approved"
        ? `${session.name} approved the salary change for ${employee?.name ?? "the employee"} — new base salary LKR ${Number(entry.proposed_salary).toLocaleString()}.`
        : `${session.name} rejected the proposed salary change for ${employee?.name ?? "the employee"}.${note ? ` Note: ${note}` : ""}`
    );
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session.sub,
    actor_name: session.name,
    action: `salary_progression.${decision}`,
    target: employee?.name ?? entry.user_id,
    meta: { entryId: id, proposedSalary: entry.proposed_salary },
  });

  return NextResponse.json({ entry: updated });
}
