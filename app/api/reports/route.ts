import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole, type AppRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { notifyRoles, notify } from "@/lib/notify";

const HR_TIER = ["hr_admin", "hr_director", "super_admin"] as const;
const TARGETABLE_ROLES: AppRole[] = ["super_admin", "hr_director", "hr_admin"];

// GET /api/reports — persisted, cross-role-visible report snapshots.
// Uses the service-role client, so visibility is enforced here (mirrors
// the reports_select RLS policy): Super Admin sees everything, everyone
// else sees reports they generated plus any where their role is targeted.
export async function GET() {
  const session = await getSession();
  if (!requireRole(session, [...HR_TIER])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!session!.companyId) return NextResponse.json({ error: "Platform admins don't have company reports" }, { status: 400 });

  const { data, error } = await supabaseAdmin
    .from("reports")
    .select("*, generator:users!reports_generated_by_fkey(id, name, title, avatar_color, avatar_url)")
    .eq("company_id", session!.companyId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) return NextResponse.json({ error: "Could not load reports" }, { status: 500 });

  const visible =
    session!.role === "super_admin"
      ? data || []
      : (data || []).filter((r: any) => r.generated_by === session!.sub || (r.target_roles || []).includes(session!.role));

  return NextResponse.json({ reports: visible });
}

// POST /api/reports — compiles a fuller cross-department snapshot than the
// quick /api/reports/send ping, persists it to the `reports` table so it
// stays visible on the Reports page, and notifies whichever roles were
// targeted (excluding the generator themself).
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!requireRole(session, [...HR_TIER])) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!session!.companyId) return NextResponse.json({ error: "Platform admins can't generate company reports" }, { status: 400 });
  const companyId = session!.companyId;

  const { title, note, targetRoles, targetEmployeeId } = await req.json().catch(() => ({}));
  if (!title?.trim()) return NextResponse.json({ error: "Report title is required" }, { status: 400 });

  const roles: AppRole[] = Array.isArray(targetRoles)
    ? targetRoles.filter((r: string): r is AppRole => TARGETABLE_ROLES.includes(r as AppRole))
    : [];
  if (roles.length === 0 && !targetEmployeeId) return NextResponse.json({ error: "Select at least one role or employee to share with" }, { status: 400 });

  const [totalUsers, headcountByDept, attendanceToday, leaveByStatus, leaveByType, offboardingOpen, recruitmentSummary, payrollByMonth] =
    await Promise.all([
      supabaseAdmin.from("users").select("id", { count: "exact", head: true }).eq("account_status", "active").eq("company_id", companyId),
      supabaseAdmin.rpc("headcount_by_department", { p_company_id: companyId }),
      supabaseAdmin.rpc("attendance_today", { p_company_id: companyId }),
      supabaseAdmin.rpc("leave_by_status", { p_company_id: companyId }),
      supabaseAdmin.rpc("leave_by_type", { p_company_id: companyId }),
      supabaseAdmin.from("offboarding").select("id", { count: "exact", head: true }).neq("status", "completed").eq("company_id", companyId),
      supabaseAdmin.rpc("recruitment_summary", { p_company_id: companyId }),
      supabaseAdmin.rpc("payroll_by_month", { p_company_id: companyId }),
    ]);

  const snapshot = {
    generatedAt: new Date().toISOString(),
    totalActiveEmployees: totalUsers.count ?? 0,
    headcountByDepartment: headcountByDept.data || [],
    attendanceToday: attendanceToday.data || [],
    leaveByStatus: leaveByStatus.data || [],
    leaveByType: leaveByType.data || [],
    offboardingOpen: offboardingOpen.count ?? 0,
    recruitment: recruitmentSummary.data?.[0] ?? { open_postings: 0, active_candidates: 0 },
    payrollByMonth: (payrollByMonth.data || []).slice(-6),
  };

  const { data: report, error } = await supabaseAdmin
    .from("reports")
    .insert({
      title: title.trim(),
      note: note?.trim() || "",
      target_roles: roles,
      snapshot,
      generated_by: session!.sub,
      company_id: companyId,
    })
    .select("*, generator:users!reports_generated_by_fkey(id, name, title, avatar_color, avatar_url)")
    .single();
  if (error || !report) return NextResponse.json({ error: "Could not generate report" }, { status: 500 });

  const present = snapshot.attendanceToday.find((a: { status: string; count: number }) => a.status === "Present")?.count ?? 0;
  const pending = snapshot.leaveByStatus.find((l: { status: string; count: number }) => l.status === "Pending")?.count ?? 0;
  const notifyBody = note?.trim()
    ? `${note.trim()} · ${snapshot.totalActiveEmployees} active, ${present} present today, ${pending} leave request(s) pending.`
    : `${snapshot.totalActiveEmployees} active employees · ${present} present today · ${pending} leave request(s) pending.`;

  // Notify by role
  if (roles.length > 0) {
    await notifyRoles(roles, `New report: ${report.title}`, notifyBody, session!.sub, session!.companyId);
  }

  // Notify a specific employee directly
  if (targetEmployeeId) {
    // Validate that the employee belongs to the same company
    const { data: empUser } = await supabaseAdmin
      .from("users")
      .select("id, company_id, name")
      .eq("id", targetEmployeeId)
      .eq("company_id", companyId)
      .single();
    if (empUser) {
      await notify(
        empUser.id,
        `New report shared with you: ${report.title}`,
        note?.trim()
          ? `${note.trim()} — Shared by HR Director.`
          : `An HR report has been shared with you. Please check the Reports section for details.`,
        companyId,
      );
    }
  }

  await supabaseAdmin.from("audit_log").insert({
    actor_id: session!.sub,
    actor_name: session!.name,
    action: "report.create",
    target: report.id,
    meta: { title: report.title, targetRoles: roles },
  });

  return NextResponse.json({ report }, { status: 201 });
}
