import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// GET /api/team — "my direct reports" for whoever is signed in. Anyone can
// be a manager here (there's no separate manager role — manager_id is what
// makes it so), so this is scoped to session.sub only; it never accepts a
// target user id. Uses the admin client because RLS normally restricts an
// employee-role session to their own leave/attendance/goals rows, and a
// manager needs to see their reports' rows without needing hr/admin.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data: reports, error } = await supabaseAdmin
    .from("users")
    .select("id, name, email, title, department, account_status, avatar_color, avatar_url, leave_annual, leave_casual, leave_medical")
    .eq("manager_id", session.sub)
    .order("name", { ascending: true });
  if (error) return NextResponse.json({ error: "Could not load your team" }, { status: 500 });

  if (!reports || reports.length === 0) {
    return NextResponse.json({ reports: [], pendingLeave: [], todayAttendance: {}, goalsSummary: {} });
  }

  const reportIds = reports.map((r) => r.id);
  const today = new Date().toISOString().slice(0, 10);

  const [{ data: pendingLeave }, { data: attendanceRows }, { data: goalRows }] = await Promise.all([
    supabaseAdmin
      .from("leave_requests")
      .select("id, user_id, type, from_date, to_date, days, reason, status, created_at")
      .in("user_id", reportIds)
      .eq("status", "Pending")
      .order("created_at", { ascending: true }),
    supabaseAdmin.from("attendance").select("user_id, status, check_in, check_out").in("user_id", reportIds).eq("date", today),
    supabaseAdmin.from("goals").select("user_id, progress, done").in("user_id", reportIds),
  ]);

  const todayAttendance: Record<string, { status: string; check_in: string | null; check_out: string | null }> = {};
  for (const a of attendanceRows || []) todayAttendance[a.user_id] = { status: a.status, check_in: a.check_in, check_out: a.check_out };

  const goalsSummary: Record<string, { total: number; done: number; avgProgress: number }> = {};
  for (const id of reportIds) goalsSummary[id] = { total: 0, done: 0, avgProgress: 0 };
  for (const g of goalRows || []) {
    const s = goalsSummary[g.user_id];
    s.total += 1;
    if (g.done) s.done += 1;
    s.avgProgress += g.progress;
  }
  for (const id of reportIds) {
    if (goalsSummary[id].total > 0) goalsSummary[id].avgProgress = Math.round(goalsSummary[id].avgProgress / goalsSummary[id].total);
  }

  return NextResponse.json({ reports, pendingLeave: pendingLeave || [], todayAttendance, goalsSummary });
}
