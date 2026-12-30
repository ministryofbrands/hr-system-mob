import { NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate } from "@/lib/time";

export async function GET() {
  const session = await getSession();
  if (!requireRole(session, ["hr_admin", "hr_director", "super_admin", "system_admin"])) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!session!.companyId) return NextResponse.json({ error: "Platform admins don't have an attendance dashboard" }, { status: 400 });

  // Automatically execute 5:15 PM auto-checkout if past cutoff
  const { performAutoCheckout } = await import("@/lib/autoCheckout");
  await performAutoCheckout().catch(() => {});

  const date = getColomboDate();

  const [overview, recentRpc, branchSummaryRpc, companyBranches, usersQuery] = await Promise.all([
    supabaseAdmin.rpc("attendance_overview", { p_company_id: session!.companyId }),
    supabaseAdmin.rpc("recent_attendance_today", { limit_count: 50, p_company_id: session!.companyId }),
    supabaseAdmin.rpc("multi_branch_attendance_today", { p_company_id: session!.companyId }),
    supabaseAdmin.from("branches").select("name").eq("company_id", session!.companyId),
    supabaseAdmin.from("users").select("id, branch_name").eq("company_id", session!.companyId),
  ]);

  // Map user ID to branch_name
  const userBranchMap = new Map<string, string>();
  (usersQuery.data || []).forEach((u: any) => {
    userBranchMap.set(u.id, u.branch_name || "Headquarters");
  });

  const recentWithBranch = (recentRpc.data || []).map((r: any) => ({
    ...r,
    branch_name: userBranchMap.get(r.user_id) || "Headquarters",
  }));

  // Fallback branch list if RPC not yet created in remote DB
  let branchSummaries = branchSummaryRpc.data;
  if (!branchSummaries || branchSummaries.length === 0) {
    const branchNames = new Set<string>();
    (companyBranches.data || []).forEach((b: any) => branchNames.add(b.name));
    (usersQuery.data || []).forEach((u: any) => branchNames.add(u.branch_name || "Headquarters"));
    if (branchNames.size === 0) branchNames.add("Headquarters");

    branchSummaries = Array.from(branchNames).map((bName) => {
      const branchUsers = (usersQuery.data || []).filter((u: any) => (u.branch_name || "Headquarters") === bName);
      const branchUserIds = new Set(branchUsers.map((u: any) => u.id));
      const branchRecents = recentWithBranch.filter((r: any) => branchUserIds.has(r.user_id));

      const present = branchRecents.filter((r: any) =>
        r.status === "Present" || r.status === "Present (WFH)" || r.status === "Half Day" || r.status === "Half Day (WFH)"
      ).length;
      const late = branchRecents.filter((r: any) => r.status === "Late" || r.status === "Late (WFH)").length;
      const total = branchUsers.length;

      return {
        branch_name: bName,
        total_employees: total,
        present_count: present,
        late_count: late,
        on_leave_count: 0,
        absent_count: Math.max(0, total - (present + late)),
      };
    });
  }

  // Robust headcount calculation ensuring Half Day and WFH statuses are properly counted
  const totalEmployees = (usersQuery.data || []).length;
  const presentEmployees = recentWithBranch.filter((r: any) =>
    ["Present", "Present (WFH)", "Half Day", "Half Day (WFH)"].includes(r.status)
  ).length;
  const lateEmployees = recentWithBranch.filter((r: any) =>
    ["Late", "Late (WFH)"].includes(r.status)
  ).length;
  const onLeaveCount = overview.data?.[0]?.on_leave ?? 0;
  const absentCount = Math.max(0, totalEmployees - (presentEmployees + lateEmployees + onLeaveCount));

  const finalOverview = {
    total_active: totalEmployees || (overview.data?.[0]?.total_active ?? 0),
    present: presentEmployees,
    late: lateEmployees,
    on_leave: onLeaveCount,
    absent: absentCount,
  };

  return NextResponse.json({
    overview: finalOverview,
    recent: recentWithBranch,
    branchSummaries: branchSummaries || [],
  });
}
