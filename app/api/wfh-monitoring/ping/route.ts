import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate, getColomboTime } from "@/lib/time";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const {
    mouseMoves = 0,
    mouseClicks = 0,
    keystrokes = 0,
    scrolls = 0,
    isIdle = false,
    forceEnd = false,
  } = body;

  const date = getColomboDate();
  const time = getColomboTime(); // "HH:mm"

  // 1. STRICT WFH ELIGIBILITY GATE: Check if user is officially marked as WFH today
  const { data: attendance } = await supabaseAdmin
    .from("attendance")
    .select("id, check_in, check_out, status, wfh_mode")
    .eq("user_id", session.sub)
    .eq("date", date)
    .maybeSingle();

  // Also check if user has an Approved WFH request for today
  const { data: wfhReq } = await supabaseAdmin
    .from("wfh_requests")
    .select("id, status")
    .eq("user_id", session.sub)
    .eq("date", date)
    .eq("status", "Approved")
    .maybeSingle();

  const isWfhEmployee = !!(attendance?.wfh_mode || wfhReq || String(attendance?.status).includes("WFH"));

  // Office Employees and other non-WFH arrangements MUST NOT be included in mouse tracking
  if (!isWfhEmployee) {
    return NextResponse.json({
      isWfhTrackable: false,
      isShiftEnded: true,
      trackingStatus: "ended",
      message: "Mouse and activity tracking is strictly restricted to approved WFH employees.",
    });
  }

  // 2. AUTOMATIC WFH SHUTDOWN ENGINE: Check if WFH shift has ended or user checked out
  const isCheckedIn = !!(attendance && attendance.check_in);
  const isCheckedOut = !!(attendance && attendance.check_out);
  const isPastShiftCutoff = time >= "17:15"; // Standard WFH shift cutoff

  const shouldShutdown = forceEnd || isCheckedOut || !isCheckedIn || isPastShiftCutoff;

  if (shouldShutdown) {
    // End WFH session cleanly
    const { data: summary } = await supabaseAdmin
      .from("wfh_activity_summaries")
      .select("id, wfh_session_end")
      .eq("user_id", session.sub)
      .eq("date", date)
      .maybeSingle();

    if (summary && !summary.wfh_session_end) {
      await supabaseAdmin
        .from("wfh_activity_summaries")
        .update({
          status: "Offline",
          wfh_session_end: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", summary.id);

      // Log WFH Timeline Event: Session Ended
      await supabaseAdmin.from("wfh_activity_events").insert({
        user_id: session.sub,
        company_id: session.companyId,
        date,
        timestamp: new Date().toISOString(),
        event_type: "wfh_session_ended",
        mouse_moves: 0,
        mouse_clicks: 0,
        key_strokes: 0,
        scrolls: 0,
        details: "WFH Mouse & Activity Monitoring Automatically Ended",
      });
    }

    return NextResponse.json({
      isWfhTrackable: false,
      isShiftEnded: true,
      trackingStatus: "ended",
      message: "WFH Mouse monitoring session automatically ended outside approved WFH working hours.",
    });
  }

  // 3. WFH ACTIVE MONITORING SESSION
  const nowIso = new Date().toISOString();
  const currentStatus = isIdle ? "Idle" : "Active";

  // Check or create summary record
  const { data: existingSummary } = await supabaseAdmin
    .from("wfh_activity_summaries")
    .select("*")
    .eq("user_id", session.sub)
    .eq("date", date)
    .maybeSingle();

  const activeAdd = isIdle ? 0 : 30; // 30s ping cycle
  const idleAdd = isIdle ? 30 : 0;

  if (existingSummary) {
    const wasIdle = existingSummary.status === "Idle";
    const statusChanged = (wasIdle && !isIdle) || (!wasIdle && isIdle);

    await supabaseAdmin
      .from("wfh_activity_summaries")
      .update({
        status: currentStatus,
        last_interaction_at: nowIso,
        last_mouse_activity_at: (mouseMoves > 0 || mouseClicks > 0) ? nowIso : existingSummary.last_mouse_activity_at || nowIso,
        total_active_seconds: (existingSummary.total_active_seconds || 0) + activeAdd,
        total_idle_seconds: (existingSummary.total_idle_seconds || 0) + idleAdd,
        total_mouse_clicks: (existingSummary.total_mouse_clicks || 0) + (mouseClicks || 0),
        total_mouse_moves: (existingSummary.total_mouse_moves || 0) + (mouseMoves || 0),
        total_keystrokes: (existingSummary.total_keystrokes || 0) + (keystrokes || 0),
        total_scrolls: (existingSummary.total_scrolls || 0) + (scrolls || 0),
        updated_at: nowIso,
      })
      .eq("id", existingSummary.id);

    // Log Timeline Event if status transitioned (e.g. Active -> Idle or Idle -> Activity Resumed)
    if (statusChanged) {
      await supabaseAdmin.from("wfh_activity_events").insert({
        user_id: session.sub,
        company_id: session.companyId,
        date,
        timestamp: nowIso,
        event_type: isIdle ? "idle" : "activity_resumed",
        mouse_moves: mouseMoves || 0,
        mouse_clicks: mouseClicks || 0,
        key_strokes: keystrokes || 0,
        scrolls: scrolls || 0,
        details: isIdle ? "No input detected (Idle threshold 3m)" : "Mouse & keyboard activity resumed",
      });
    }
  } else {
    // Initialize WFH Summary & Session Start Event
    await supabaseAdmin.from("wfh_activity_summaries").insert({
      user_id: session.sub,
      company_id: session.companyId,
      date,
      wfh_session_start: attendance.check_in ? `${date}T${attendance.check_in}:00` : nowIso,
      last_interaction_at: nowIso,
      last_mouse_activity_at: nowIso,
      total_active_seconds: activeAdd,
      total_idle_seconds: idleAdd,
      total_mouse_clicks: mouseClicks || 0,
      total_mouse_moves: mouseMoves || 0,
      total_keystrokes: keystrokes || 0,
      total_scrolls: scrolls || 0,
      status: currentStatus,
      scheduled_hours_str: "08:30 - 17:00",
    });

    await supabaseAdmin.from("wfh_activity_events").insert({
      user_id: session.sub,
      company_id: session.companyId,
      date,
      timestamp: nowIso,
      event_type: "wfh_session_start",
      mouse_moves: mouseMoves || 0,
      mouse_clicks: mouseClicks || 0,
      key_strokes: keystrokes || 0,
      scrolls: scrolls || 0,
      details: "WFH Mouse & Activity Monitoring Session Started",
    });
  }

  return NextResponse.json({
    isWfhTrackable: true,
    trackingStatus: "active",
    isShiftEnded: false,
    status: currentStatus,
  });
}
