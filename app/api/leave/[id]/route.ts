import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin, supabaseForToken } from "@/lib/supabase";
import { notify, notifyRoles } from "@/lib/notify";
import { canConfirmLeave, canDecideLeave } from "@/lib/permissions";

const BALANCE_COLUMN: Record<string, "leave_annual" | "leave_casual" | "leave_medical"> = {
  Annual: "leave_annual",
  Casual: "leave_casual",
  Medical: "leave_medical",
};

const CANCELLABLE_STATUSES = ["Pending", "Pending Director Approval", "Approved"];

// DELETE: cancel own pending/awaiting-approval/approved request (refunds the balance).
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;

  const db = supabaseForToken(session.token);
  const { data: request } = await db.from("leave_requests").select("*").eq("id", id).single();
  if (!request) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (request.user_id !== session.sub && session.role === "employee") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  // supabaseForToken is RLS-scoped, and leave_select's RLS policy already
  // enforces company matching for HR roles (0026 migration) — so if this
  // row was fetched at all as non-owner, it's already same-company. This
  // check is just belt-and-suspenders in case that policy ever regresses.
  if (session.role !== "employee" && !session.isPlatformAdmin) {
    const { data: owner } = await db.from("users").select("company_id").eq("id", request.user_id).maybeSingle();
    if (owner && owner.company_id !== session.companyId) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }
  if (!CANCELLABLE_STATUSES.includes(request.status)) {
    return NextResponse.json({ error: "This request can no longer be cancelled" }, { status: 400 });
  }

  if (request.status === "Pending" || request.status === "Pending Director Approval" || request.status === "Approved") {
    const column = BALANCE_COLUMN[request.type];
    const paidDays = Number(request.days) - Number(request.unpaid_days || 0);
    const { data: user } = await db.from("users").select(column).eq("id", request.user_id).single();
    const balance = (user as unknown as Record<string, number>)?.[column] ?? 0;
    await db.from("users").update({ [column]: balance + paidDays }).eq("id", request.user_id);
  }

  const { error } = await db.from("leave_requests").update({ status: "Cancelled" }).eq("id", id);
  if (error) return NextResponse.json({ error: "Could not cancel request" }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// PATCH: two-step approval.
//   action "confirm" — HR Admin (or HR Director/Super Admin) reviews a
//     Pending request and forwards it to the HR Director with a note.
//     Does NOT decide the outcome.
//   action "approve" / "reject" — HR Director (or Super Admin) makes the
//     final call, on either a confirmed request or (director/super admin
//     only, as a senior override) directly on a still-Pending one.
// Uses the admin client because it may need to adjust a balance belonging
// to someone else and because HR/Director actions are privileged writes
// the self-update trigger deliberately blocks for a plain user token.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  const { action, reviewNote } = await req.json();
  if (!["confirm", "approve", "reject"].includes(action)) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const { data: request } = await supabaseAdmin.from("leave_requests").select("*, applicant:users!leave_requests_user_id_fkey(company_id)").eq("id", id).single();
  if (!request) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (!session.isPlatformAdmin && (request as any).applicant?.company_id !== session.companyId) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (action === "confirm") {
    if (!canConfirmLeave(session)) {
      return NextResponse.json({ error: "Only HR Admin (or HR Director/Super Admin) can confirm a leave request" }, { status: 403 });
    }
    if (request.status !== "Pending") {
      return NextResponse.json({ error: "Only pending requests can be confirmed" }, { status: 400 });
    }

    const { data: updated, error } = await supabaseAdmin
      .from("leave_requests")
      .update({
        status: "Pending Director Approval",
        hr_confirmed_by: session.sub,
        hr_confirmed_at: new Date().toISOString(),
        hr_confirmation_note: reviewNote || "",
      })
      .eq("id", id)
      .select("*, applicant:users!leave_requests_user_id_fkey(name, department, avatar_color)")
      .single();
    if (error || !updated) return NextResponse.json({ error: "Could not confirm request" }, { status: 500 });

    await notifyRoles(
      ["hr_director", "super_admin"],
      "Leave request ready for approval",
      `${session.name} confirmed ${updated.applicant?.name || "an employee"}'s ${String(request.type).toLowerCase()} leave request — it needs your decision.`,
      session.sub,
      session.companyId
    );
    await supabaseAdmin
      .from("audit_log")
      .insert({ actor_id: session.sub, actor_name: session.name, action: "leave.confirm", target: id });

    return NextResponse.json({ request: updated });
  }

  // approve / reject
  const status = action === "approve" ? "Approved" : "Rejected";
  if (!canDecideLeave(session)) {
    return NextResponse.json({ error: "Only an HR Director (or Super Admin) can approve or reject a leave request" }, { status: 403 });
  }
  if (!["Pending", "Pending Director Approval"].includes(request.status)) {
    return NextResponse.json({ error: "This request has already been decided" }, { status: 400 });
  }

  if (status === "Rejected") {
    const column = BALANCE_COLUMN[request.type];
    const paidDays = Number(request.days) - Number(request.unpaid_days || 0);
    const { data: user } = await supabaseAdmin.from("users").select(column).eq("id", request.user_id).single();
    const balance = (user as unknown as Record<string, number>)?.[column] ?? 0;
    await supabaseAdmin.from("users").update({ [column]: balance + paidDays }).eq("id", request.user_id);
  }

  const { data: updated, error } = await supabaseAdmin
    .from("leave_requests")
    .update({ status, reviewed_by: session.sub, review_note: reviewNote || "" })
    .eq("id", id)
    .select("*, applicant:users!leave_requests_user_id_fkey(name, department, avatar_color)")
    .single();
  if (error || !updated) return NextResponse.json({ error: "Could not update request" }, { status: 500 });

  await notify(
    request.user_id,
    `Leave request ${status.toLowerCase()}`,
    `Your ${String(request.type).toLowerCase()} leave request has been ${status.toLowerCase()}${reviewNote ? `: ${reviewNote}` : "."}`
  );

  await supabaseAdmin
    .from("audit_log")
    .insert({ actor_id: session.sub, actor_name: session.name, action: `leave.${status.toLowerCase()}`, target: id });

  // Keep payroll in sync the moment a decision is made — don't wait for HR
  // to manually re-run "Process payroll". Approving unpaid days (or
  // reversing a previous approval on reject) immediately updates the
  // current cycle's draft payslip so the deduction is never stale. No-ops
  // quietly if there's no base salary yet or the payslip is already
  // finalized.
  await syncUnpaidLeaveForUser(request.user_id);

  return NextResponse.json({ request: updated });
}

/** Recompute this month's unpaid-leave deduction on the employee's draft
 *  auto-synced payslip from their current Approved leave requests. Mirrors
 *  the per-user slice of the bulk logic in POST /api/payroll, but runs
 *  right away on every approve/reject instead of waiting for the next
 *  manual payroll run. Leaves allowances/bonus HR already keyed in
 *  untouched, and never touches a payslip that's already finalized/paid. */
async function syncUnpaidLeaveForUser(userId: string) {
  const { data: user } = await supabaseAdmin
    .from("users")
    .select("base_salary, account_status, deleted_at")
    .eq("id", userId)
    .single();
  if (!user || user.base_salary == null || user.deleted_at || user.account_status !== "active") return;

  const now = new Date();
  const month = now.toLocaleString("en-US", { month: "long" });
  const year = now.getFullYear();
  const monthStart = new Date(year, now.getMonth(), 1).toISOString().slice(0, 10);
  const monthEnd = new Date(year, now.getMonth() + 1, 0).toISOString().slice(0, 10);

  const { data: unpaidRows } = await supabaseAdmin
    .from("leave_requests")
    .select("unpaid_days")
    .eq("user_id", userId)
    .eq("status", "Approved")
    .gt("unpaid_days", 0)
    .lte("from_date", monthEnd)
    .gte("to_date", monthStart);
  const unpaidDays = (unpaidRows || []).reduce((sum, r) => sum + Number(r.unpaid_days), 0);

  const { data: existing } = await supabaseAdmin
    .from("payslips")
    .select("id, allowances, bonus, overtime, approval_status, status")
    .eq("user_id", userId)
    .eq("month", month)
    .eq("year", year)
    .eq("source", "auto_sync")
    .maybeSingle();
  // Never touch a payslip that's already been finalized/paid this cycle —
  // that adjustment applies to next month's payslip instead.
  if (existing && (existing.approval_status === "finalized" || existing.status === "Paid")) return;

  const basic = Number(user.base_salary);
  const allowances = Number(existing?.allowances) || 0;
  const bonus = Number(existing?.bonus) || 0;
  const overtime = Number(existing?.overtime) || 0;
  const unpaidDeduction = Math.round((basic / 30) * unpaidDays * 100) / 100;
  const epf = Math.round(basic * 0.08 * 100) / 100;
  const etf = Math.round(basic * 0.03 * 100) / 100;
  const apit = 0;
  const net = Math.round((basic + allowances + bonus + overtime - epf - apit - unpaidDeduction) * 100) / 100;

  await supabaseAdmin.from("payslips").upsert(
    {
      user_id: userId,
      month,
      year,
      basic,
      allowances,
      bonus,
      overtime,
      epf,
      etf,
      apit,
      unpaid_days: unpaidDays,
      unpaid_deduction: unpaidDeduction,
      net,
      status: "Processing",
      approval_status: existing?.approval_status || "pending_director_approval",
      source: "auto_sync",
      synced_at: new Date().toISOString(),
    },
    { onConflict: "user_id,month,year,source", ignoreDuplicates: false }
  );
}
