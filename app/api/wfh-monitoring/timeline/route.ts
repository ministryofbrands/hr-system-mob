import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate } from "@/lib/time";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Access check: RBAC for HR Directors, HR Admins, Super Admins
  const isAuthorized = session.isPlatformAdmin || ["super_admin", "system_admin", "hr_director", "hr_admin"].includes(session.role);
  if (!isAuthorized) {
    return NextResponse.json(
      { error: "Forbidden - WFH Activity Timeline drill-down is restricted to HR Management" },
      { status: 403 }
    );
  }

  const url = new URL(req.url);
  const targetUserId = url.searchParams.get("userId");
  const date = url.searchParams.get("date") || getColomboDate();

  if (!targetUserId) {
    return NextResponse.json({ error: "userId parameter is required" }, { status: 400 });
  }

  // Log HR/Admin Audit Access for Timeline Drill-down
  try {
    await supabaseAdmin.from("wfh_audit_logs").insert({
      actor_id: session.sub,
      target_user_id: targetUserId,
      company_id: session.companyId,
      accessed_at: new Date().toISOString(),
      action: "view_wfh_employee_timeline",
    });
  } catch (auditErr) {
    console.error("WFH Audit Log error:", auditErr);
  }

  // Fetch target employee details
  const { data: targetUser } = await supabaseAdmin
    .from("users")
    .select("id, name, email, department, title, avatar_color")
    .eq("id", targetUserId)
    .single();

  if (!targetUser) return NextResponse.json({ error: "Target employee not found" }, { status: 404 });

  // Fetch summary
  const { data: summary } = await supabaseAdmin
    .from("wfh_activity_summaries")
    .select("*")
    .eq("user_id", targetUserId)
    .eq("date", date)
    .maybeSingle();

  // Fetch chronological events
  const { data: events } = await supabaseAdmin
    .from("wfh_activity_events")
    .select("*")
    .eq("user_id", targetUserId)
    .eq("date", date)
    .order("timestamp", { ascending: true });

  const timelineItems: any[] = [];

  // 1. Session start marker
  if (summary?.wfh_session_start) {
    const timeStr = new Date(summary.wfh_session_start).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
    timelineItems.push({
      id: "start",
      timeStr,
      timestamp: summary.wfh_session_start,
      label: "WFH Session Started",
      type: "session_start",
      icon: "🚀",
      badgeColor: "bg-blue-100 text-blue-800 border-blue-300",
      description: `Officially checked in for WFH shift (${summary.scheduled_hours_str || "08:30 - 17:00"})`,
    });
  }

  // 2. Timeline events
  (events || []).forEach((ev) => {
    const timeStr = new Date(ev.timestamp).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
    let label = "Activity Signal";
    let icon = "⚡";
    let badgeColor = "bg-slate-100 text-slate-800 border-slate-300";

    if (ev.event_type === "active") {
      label = "Active";
      icon = "🟢";
      badgeColor = "bg-emerald-100 text-emerald-800 border-emerald-300";
    } else if (ev.event_type === "idle") {
      label = "Idle";
      icon = "🟡";
      badgeColor = "bg-amber-100 text-amber-800 border-amber-300";
    } else if (ev.event_type === "activity_resumed") {
      label = "Activity Resumed";
      icon = "⚡";
      badgeColor = "bg-emerald-100 text-emerald-800 border-emerald-300";
    } else if (ev.event_type === "wfh_session_ended") {
      label = "WFH Monitoring Automatically Ended";
      icon = "⏹️";
      badgeColor = "bg-slate-200 text-slate-800 border-slate-400";
    }

    timelineItems.push({
      id: ev.id,
      timeStr,
      timestamp: ev.timestamp,
      label,
      type: ev.event_type,
      icon,
      badgeColor,
      description: ev.details || `${ev.mouse_moves} mouse moves, ${ev.mouse_clicks} clicks, ${ev.key_strokes} keystrokes`,
    });
  });

  // 3. Session end marker if completed
  if (summary?.wfh_session_end) {
    const timeStr = new Date(summary.wfh_session_end).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: false });
    timelineItems.push({
      id: "end",
      timeStr,
      timestamp: summary.wfh_session_end,
      label: "WFH Monitoring Automatically Ended",
      type: "session_ended",
      icon: "⏹️",
      badgeColor: "bg-slate-200 text-slate-800 border-slate-400",
      description: "Approved WFH shift ended or employee checked out. Monitoring stopped completely.",
    });
  }

  // Sort timeline chronologically
  timelineItems.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

  return NextResponse.json({
    employee: targetUser,
    date,
    summary,
    timeline: timelineItems,
    disclaimer: "Activity signals represent system interaction metrics and are not proof of continuous manual labor.",
  });
}
