import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate } from "@/lib/time";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // RBAC Access Control: Restricted to HR Director, HR Admin, Super Admin
  const isAuthorized = session.isPlatformAdmin || ["super_admin", "system_admin", "hr_director", "hr_admin"].includes(session.role);
  if (!isAuthorized) {
    return NextResponse.json(
      { error: "Forbidden - WFH Activity Monitoring Dashboard is restricted to HR Director & Administration" },
      { status: 403 }
    );
  }

  const url = new URL(req.url);
  const date = url.searchParams.get("date") || getColomboDate();

  // Log HR/Admin Audit Access
  try {
    await supabaseAdmin.from("wfh_audit_logs").insert({
      actor_id: session.sub,
      company_id: session.companyId,
      accessed_at: new Date().toISOString(),
      action: "view_wfh_monitoring_dashboard",
    });
  } catch (auditErr) {
    console.error("WFH Audit Log error:", auditErr);
  }

  // Fetch all WFH approved attendance records for target date
  let attQuery = supabaseAdmin
    .from("attendance")
    .select("id, user_id, date, check_in, check_out, status, wfh_mode, wfh_task_note")
    .eq("date", date)
    .or("wfh_mode.eq.true,status.ilike.%WFH%");

  if (!session.isPlatformAdmin && session.companyId) {
    attQuery = attQuery.eq("company_id", session.companyId);
  }

  const { data: attendanceList } = await attQuery;

  // Also fetch approved WFH requests for date
  let wfhReqQuery = supabaseAdmin
    .from("wfh_requests")
    .select("user_id, status")
    .eq("date", date)
    .eq("status", "Approved");

  if (!session.isPlatformAdmin && session.companyId) {
    wfhReqQuery = wfhReqQuery.eq("company_id", session.companyId);
  }

  const { data: wfhReqs } = await wfhReqQuery;
  const approvedWfhUserIds = new Set([
    ...(attendanceList || []).map((a) => a.user_id),
    ...(wfhReqs || []).map((w) => w.user_id),
  ]);

  if (approvedWfhUserIds.size === 0) {
    return NextResponse.json({
      date,
      totalWfhEmployees: 0,
      activeCount: 0,
      idleCount: 0,
      offlineCount: 0,
      totalWfhActiveHoursStr: "0h 0m",
      wfhEmployees: [],
    });
  }

  // Fetch users for WFH roster
  const { data: users } = await supabaseAdmin
    .from("users")
    .select("id, name, email, department, title, avatar_color, avatar_url, phone, company_id")
    .in("id", Array.from(approvedWfhUserIds));

  // Fetch WFH activity summaries for target date
  const { data: summaries } = await supabaseAdmin
    .from("wfh_activity_summaries")
    .select("*")
    .eq("date", date);

  const summaryMap = new Map<string, any>();
  (summaries || []).forEach((s) => summaryMap.set(s.user_id, s));

  const attendanceMap = new Map<string, any>();
  (attendanceList || []).forEach((a) => attendanceMap.set(a.user_id, a));

  const formatSecs = (s: number) => {
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    if (hrs > 0) return `${hrs}h ${mins}m`;
    return `${mins}m`;
  };

  const wfhRoster: any[] = [];
  let totalActiveSecsSum = 0;

  for (const u of users || []) {
    const att = attendanceMap.get(u.id);
    const sum = summaryMap.get(u.id);

    const isCheckedIn = !!(att && att.check_in);
    const isCheckedOut = !!(att && att.check_out);

    let status = sum?.status || (isCheckedOut ? "Offline" : isCheckedIn ? "Active" : "Offline");
    if (isCheckedOut) status = "Offline";

    const activeSecs = sum?.total_active_seconds || 0;
    const idleSecs = sum?.total_idle_seconds || 0;
    totalActiveSecsSum += activeSecs;

    // Calculate session duration
    let sessionDurationStr = "0m";
    if (sum?.wfh_session_start) {
      const startMs = new Date(sum.wfh_session_start).getTime();
      const endMs = sum.wfh_session_end ? new Date(sum.wfh_session_end).getTime() : Date.now();
      const durSecs = Math.max(0, Math.floor((endMs - startMs) / 1000));
      sessionDurationStr = formatSecs(durSecs);
    }

    wfhRoster.push({
      userId: u.id,
      employeeId: `EMP-${u.id.slice(0, 6).toUpperCase()}`,
      name: u.name,
      email: u.email,
      department: u.department || "General",
      title: u.title || "Employee",
      avatarColor: u.avatar_color || "#06b6d4",
      avatarUrl: u.avatar_url || null,
      phone: u.phone || "",
      wfhDate: date,
      scheduledHours: sum?.scheduled_hours_str || "08:30 - 17:00",
      checkIn: att?.check_in || null,
      checkOut: att?.check_out || null,
      status, // 'Active' | 'Idle' | 'Offline'
      wfhSessionStart: sum?.wfh_session_start || (att?.check_in ? `${date}T${att.check_in}:00` : null),
      wfhSessionEnd: sum?.wfh_session_end || (att?.check_out ? `${date}T${att.check_out}:00` : null),
      lastMouseActivityAt: sum?.last_mouse_activity_at || sum?.last_interaction_at || null,
      lastInteractionAt: sum?.last_interaction_at || null,
      totalActiveSeconds: activeSecs,
      totalIdleSeconds: idleSecs,
      totalActiveTimeStr: formatSecs(activeSecs),
      totalIdleTimeStr: formatSecs(idleSecs),
      sessionDurationStr,
      mouseClicks: sum?.total_mouse_clicks || 0,
      mouseMoves: sum?.total_mouse_moves || 0,
      keystrokes: sum?.total_keystrokes || 0,
      scrolls: sum?.total_scrolls || 0,
      wfhTaskNote: att?.wfh_task_note || null,
    });
  }

  const activeCount = wfhRoster.filter((r) => r.status === "Active").length;
  const idleCount = wfhRoster.filter((r) => r.status === "Idle").length;
  const offlineCount = wfhRoster.filter((r) => r.status === "Offline").length;

  return NextResponse.json({
    date,
    totalWfhEmployees: wfhRoster.length,
    activeCount,
    idleCount,
    offlineCount,
    totalWfhActiveHoursStr: formatSecs(totalActiveSecsSum),
    wfhEmployees: wfhRoster,
  });
}
