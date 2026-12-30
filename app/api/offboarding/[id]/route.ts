import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { canApproveOffboarding } from "@/lib/permissions";

// PATCH: HR Admin can edit the checklist. Marking a case complete (which
// finalizes the employee's account as "offboarded" and revokes access) is
// the termination-approval step from the spec, so it's HR Director /
// Super Admin only — HR Admin alone cannot finalize a termination.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin", "system_admin"])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const { id } = await params;
  const { checklist, complete, approve, reject, reason, lastWorkingDay } = await req.json();

  const { data: existing } = await supabaseAdmin.from("offboarding").select("*").eq("id", id).single();
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!session!.isPlatformAdmin && existing.company_id && existing.company_id !== session!.companyId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const isApproveAction = complete || approve;

  if ((isApproveAction || reject) && !canApproveOffboarding(session)) {
    return NextResponse.json({ error: "Only an authorized HR Director, Admin, or Super Admin can approve or reject a termination" }, { status: 403 });
  }

  const update: Record<string, unknown> = {};
  if (!existing.company_id && session!.companyId) {
    update.company_id = session!.companyId;
  }
  if (Array.isArray(checklist)) update.checklist = checklist;
  if (reason) update.reason = reason;
  if (lastWorkingDay) update.last_working_day = lastWorkingDay;
  const now = new Date();
  const deadline = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  if (isApproveAction) {
    update.status = "completed";
    update.exit_completed_at = now.toISOString();
    update.revocation_deadline = deadline.toISOString();
    update.account_revocation_status = "PENDING_REVOCATION";
    update.approval_status = "approved";
    update.approved_at = now.toISOString();
    update.relieving_letter_number = `HR/LET/2026/${Math.floor(100 + Math.random() * 900)}`;
  }
  if (reject) {
    update.status = "in_progress";
    update.approval_status = "rejected";
    update.approved_at = now.toISOString();
  }

  let { data: updated, error } = await supabaseAdmin.from("offboarding").update(update).eq("id", id).select().single();

  if (error) {
    console.error("Offboarding primary update error:", error);
    // Fallback: minimal update of core status fields
    const safeUpdate: Record<string, unknown> = {
      status: isApproveAction ? "completed" : "in_progress",
    };
    if (isApproveAction) {
      safeUpdate.exit_completed_at = now.toISOString();
      safeUpdate.account_revocation_status = "PENDING_REVOCATION";
    }
    const fallbackRes = await supabaseAdmin.from("offboarding").update(safeUpdate).eq("id", id).select().single();
    if (fallbackRes.error) {
      console.error("Offboarding fallback update error:", fallbackRes.error);
      return NextResponse.json({ error: fallbackRes.error.message || "Could not update offboarding case" }, { status: 500 });
    }
    updated = fallbackRes.data;
  }

  if (isApproveAction) {
    // Keep employment_status = 'RELIEVED' and account_status = 'offboarding' until 24h cutoff executes
    await supabaseAdmin
      .from("users")
      .update({
        employment_status: "RELIEVED",
        account_status: "offboarding",
      })
      .eq("id", existing.user_id);

    await supabaseAdmin.from("audit_log").insert({
      actor_id: session!.sub,
      actor_name: session!.name,
      action: "employee.exit.completed_and_24h_timer_started",
      target: existing.user_id,
      company_id: session!.companyId || existing.company_id,
      meta: {
        employee_id: existing.user_id,
        exit_completed_at: now.toISOString(),
        revocation_deadline: deadline.toISOString(),
        account_status: "PENDING_REVOCATION",
        relieving_letter_number: updated.relieving_letter_number,
      },
    });
  }

  if (reject) {
    await supabaseAdmin
      .from("users")
      .update({
        employment_status: "ACTIVE",
        account_status: "active",
      })
      .eq("id", existing.user_id);
  }

  return NextResponse.json({ case: updated });
}
