import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notifyRoles } from "@/lib/notify";

// POST /api/reports/send — HR Admin compiles a quick operational snapshot
// (attendance, pending leave, offboarding, recruitment) and pushes it to
// HR Director / Super Admin as a notification, with an optional note of
// their own. HR Director and Super Admin can also send one — useful for
// cross-checking or looping in Super Admin — but this is primarily the
// "HR Admin reports up to HR Director" channel called out in the spec.
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!session!.companyId) {
    return NextResponse.json({ error: "Platform admins can't send a company operational report" }, { status: 400 });
  }
  const companyId = session!.companyId;

  const { note } = await req.json().catch(() => ({ note: "" }));

  const [totalUsers, attendanceToday, leaveByStatus, offboardingOpen, recruitmentSummary] = await Promise.all([
    supabaseAdmin.from("users").select("id", { count: "exact", head: true }).eq("account_status", "active").eq("company_id", companyId),
    supabaseAdmin.rpc("attendance_today", { p_company_id: companyId }),
    supabaseAdmin.rpc("leave_by_status", { p_company_id: companyId }),
    supabaseAdmin.from("offboarding").select("id", { count: "exact", head: true }).neq("status", "completed").eq("company_id", companyId),
    supabaseAdmin.rpc("recruitment_summary", { p_company_id: companyId }),
  ]);

  const present = (attendanceToday.data || []).find((a: { status: string; count: number }) => a.status === "Present")?.count ?? 0;
  const pendingLeave = (leaveByStatus.data || []).find((l: { status: string; count: number }) => l.status === "Pending")?.count ?? 0;
  const recruitment = recruitmentSummary.data?.[0] ?? { open_postings: 0, active_candidates: 0 };

  const summary = [
    `${totalUsers.count ?? 0} active employees`,
    `${present} present today`,
    `${pendingLeave} leave request(s) pending review`,
    `${offboardingOpen.count ?? 0} offboarding case(s) in progress`,
    `${recruitment.open_postings} open role(s), ${recruitment.active_candidates} candidate(s) in pipeline`,
  ].join(" · ");

  const body = note ? `${summary}\n\nNote from ${session!.name}: ${note}` : summary;

  const recipients = await notifyRoles(["hr_director", "super_admin"], `Operational report from ${session!.name}`, body, session!.sub, session!.companyId);

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "report.send",
    target: "hr_director",
    meta: { note: note || null },
  });

  return NextResponse.json({ ok: true, sentTo: recipients.length });
}
