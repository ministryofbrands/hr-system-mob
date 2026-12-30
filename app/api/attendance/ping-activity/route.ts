import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate, getColomboTime } from "@/lib/time";
import { getCompanyOfficeGeofence, calculateDistanceMeters } from "@/lib/geofence";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const {
    lat,
    lng,
    accuracy,
    activityStatus, // 'active' | 'idle'
    mouseCount = 0,
    keyboardCount = 0,
    scrollCount = 0,
    systemActionCount = 0,
    workArrangement = "office",
    trackingStatus = "active",
    forceEnd = false,
  } = body;

  const date = getColomboDate();
  const time = getColomboTime(); // "HH:mm"

  // Check today's attendance record
  const { data: attendance } = await supabaseAdmin
    .from("attendance")
    .select("id, check_in, check_out, status, wfh_mode")
    .eq("user_id", session.sub)
    .eq("date", date)
    .maybeSingle();

  // AUTOMATIC WORKING-HOURS SHUTDOWN VERIFICATION:
  // 1. Employee checked out -> Tracking session ended
  // 2. Employee not checked in -> Tracking session not active
  // 3. Time past 17:00 (5:00 PM) standard cutoff or custom shift end -> Tracking session ended
  const isCheckedIn = !!(attendance && attendance.check_in);
  const isCheckedOut = !!(attendance && attendance.check_out);
  const isPastShiftCutoff = time >= "17:15"; // Standard shift cutoff

  const shouldShutdown = forceEnd || isCheckedOut || !isCheckedIn || isPastShiftCutoff;

  if (shouldShutdown) {
    // Perform clean automatic working-hours shutdown
    const finalTrackingStatus = "ended";
    const finalActivityStatus = "offline";

    await supabaseAdmin
      .from("users")
      .update({
        activity_status: finalActivityStatus,
        tracking_status: finalTrackingStatus,
        last_active_at: new Date().toISOString(),
      })
      .eq("id", session.sub);

    // Update activity log to ended
    const { data: existingLog } = await supabaseAdmin
      .from("employee_activity_logs")
      .select("id, active_duration_seconds, idle_duration_seconds")
      .eq("user_id", session.sub)
      .eq("date", date)
      .maybeSingle();

    if (existingLog) {
      await supabaseAdmin
        .from("employee_activity_logs")
        .update({
          status: "ended",
          tracking_status: "ended",
          session_end_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", existingLog.id);
    }

    return NextResponse.json({
      ok: true,
      isShiftEnded: true,
      trackingStatus: "ended",
      activityStatus: "offline",
      message: "Tracking session cleanly ended outside authorized working hours.",
    });
  }

  // Active shift period logic:
  const isWfh = attendance?.wfh_mode || String(attendance?.status).includes("WFH") || workArrangement === "wfh";
  const finalWorkArrangement = isWfh ? "wfh" : "office";

  // Location calculation if valid real GPS provided
  let hasValidGps = false;
  let numericLat: number | null = null;
  let numericLng: number | null = null;
  let locationName = null;
  let distMeters = null;

  if (lat != null && lng != null && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
    numericLat = Number(lat);
    numericLng = Number(lng);
    hasValidGps = true;

    // Fetch official company office location
    const hq = await getCompanyOfficeGeofence(session.companyId);
    distMeters = calculateDistanceMeters(numericLat, numericLng, hq.lat, hq.lng);

    const distStr = distMeters > 1000 ? `${(distMeters / 1000).toFixed(1)} km` : `${distMeters} m`;
    locationName = distMeters <= hq.radiusMeters
      ? `${hq.name} (Inside Office • ${distStr})`
      : isWfh
      ? `WFH Location (${distStr} from ${hq.name})`
      : `Outside Registered Office (${distStr} from ${hq.name})`;
  }

  const finalTrackingState = trackingStatus === "permission_denied"
    ? "permission_denied"
    : hasValidGps
    ? "active"
    : "stale";

  const isIdle = activityStatus === "idle";
  const finalActivityState = isIdle ? "idle" : "active";

  // Update public.users record
  const userPayload: Record<string, any> = {
    activity_status: finalActivityState,
    tracking_status: finalTrackingState,
    work_arrangement: finalWorkArrangement,
    last_active_at: new Date().toISOString(),
  };

  if (hasValidGps) {
    userPayload.live_lat = numericLat;
    userPayload.live_lng = numericLng;
    userPayload.location_accuracy = accuracy ? Number(accuracy) : null;
    userPayload.live_location_name = locationName;
    userPayload.last_location_ping_at = new Date().toISOString();
  }

  await supabaseAdmin
    .from("users")
    .update(userPayload)
    .eq("id", session.sub);

  // Update or insert employee_activity_logs record
  const { data: existingLog } = await supabaseAdmin
    .from("employee_activity_logs")
    .select("id, active_duration_seconds, idle_duration_seconds, mouse_signals_count, keyboard_signals_count, scroll_signals_count, system_actions_count")
    .eq("user_id", session.sub)
    .eq("date", date)
    .maybeSingle();

  const activeAdd = isIdle ? 0 : 30; // 30-second ping interval
  const idleAdd = isIdle ? 30 : 0;

  if (existingLog) {
    await supabaseAdmin
      .from("employee_activity_logs")
      .update({
        last_active_at: new Date().toISOString(),
        status: finalActivityState,
        tracking_status: finalTrackingState,
        work_arrangement: finalWorkArrangement,
        active_duration_seconds: (existingLog.active_duration_seconds || 0) + activeAdd,
        idle_duration_seconds: (existingLog.idle_duration_seconds || 0) + idleAdd,
        mouse_signals_count: (existingLog.mouse_signals_count || 0) + (mouseCount || 0),
        keyboard_signals_count: (existingLog.keyboard_signals_count || 0) + (keyboardCount || 0),
        scroll_signals_count: (existingLog.scroll_signals_count || 0) + (scrollCount || 0),
        system_actions_count: (existingLog.system_actions_count || 0) + (systemActionCount || 0),
        updated_at: new Date().toISOString(),
      })
      .eq("id", existingLog.id);
  } else {
    await supabaseAdmin
      .from("employee_activity_logs")
      .insert({
        user_id: session.sub,
        company_id: session.companyId,
        date,
        session_start_at: new Date().toISOString(),
        last_active_at: new Date().toISOString(),
        status: finalActivityState,
        tracking_status: finalTrackingState,
        work_arrangement: finalWorkArrangement,
        active_duration_seconds: activeAdd,
        idle_duration_seconds: idleAdd,
        mouse_signals_count: mouseCount || 0,
        keyboard_signals_count: keyboardCount || 0,
        scroll_signals_count: scrollCount || 0,
        system_actions_count: systemActionCount || 0,
      });
  }

  return NextResponse.json({
    ok: true,
    isShiftEnded: false,
    trackingStatus: finalTrackingState,
    activityStatus: finalActivityState,
    workArrangement: finalWorkArrangement,
    distanceMeters: distMeters,
    locationName,
  });
}
