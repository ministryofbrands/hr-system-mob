import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate } from "@/lib/time";
import { getCompanyOfficeGeofence, calculateDistanceMeters } from "@/lib/geofence";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Access check: RBAC for HR Directors, HR Admins, Super Admins
  const isAuthorized = session.isPlatformAdmin || ["super_admin", "system_admin", "hr_director", "hr_admin"].includes(session.role);
  if (!isAuthorized) {
    return NextResponse.json(
      { error: "Forbidden - Employee Activity & Location Monitoring is restricted to HR Management" },
      { status: 403 }
    );
  }

  const url = new URL(req.url);
  const date = url.searchParams.get("date") || getColomboDate();

  // Create Audit Log for Location & Activity Access (Security Requirement)
  try {
    await supabaseAdmin.from("location_access_audit_logs").insert({
      actor_id: session.sub,
      company_id: session.companyId,
      accessed_at: new Date().toISOString(),
      action: "view_monitoring_map",
      ip_address: req.headers.get("x-forwarded-for") || "internal",
    });
  } catch (auditErr) {
    console.error("Audit log error:", auditErr);
  }

  // Fetch company registered office location
  const hq = await getCompanyOfficeGeofence(session.companyId);

  // Fetch active company employees
  let userQuery = supabaseAdmin
    .from("users")
    .select(`
      id,
      name,
      email,
      department,
      title,
      avatar_color,
      avatar_url,
      phone,
      company_id,
      account_status,
      live_lat,
      live_lng,
      location_accuracy,
      live_location_name,
      last_location_ping_at,
      activity_status,
      last_active_at,
      active_duration_seconds,
      idle_duration_seconds,
      tracking_status,
      work_arrangement,
      work_city
    `)
    .eq("account_status", "active")
    .order("name", { ascending: true });

  if (!session.isPlatformAdmin && session.companyId) {
    userQuery = userQuery.eq("company_id", session.companyId);
  }

  const { data: users, error: userErr } = await userQuery;
  if (userErr) {
    return NextResponse.json({ error: "Could not fetch employees for monitoring" }, { status: 500 });
  }

  // Fetch attendance records for target date
  const { data: attendanceList } = await supabaseAdmin
    .from("attendance")
    .select("id, user_id, date, check_in, check_out, status, geo_lat, geo_lng, wfh_mode, wfh_task_note, ot_hours")
    .eq("date", date);

  const attMap = new Map<string, any>();
  (attendanceList || []).forEach((att) => attMap.set(att.user_id, att));

  // Fetch activity logs for target date
  const { data: activityLogs } = await supabaseAdmin
    .from("employee_activity_logs")
    .select("*")
    .eq("date", date);

  const actMap = new Map<string, any>();
  (activityLogs || []).forEach((act) => actMap.set(act.user_id, act));

  // Build employee monitoring records
  const monitoredEmployees: any[] = [];

  for (const u of users || []) {
    const att = attMap.get(u.id);
    const act = actMap.get(u.id);

    const isCheckedIn = !!(att && att.check_in);
    const isCheckedOut = !!(att && att.check_out);

    // Evaluate live coordinates
    const hasLat = u.live_lat != null && !isNaN(Number(u.live_lat));
    const hasLng = u.live_lng != null && !isNaN(Number(u.live_lng));
    const lat = hasLat ? Number(u.live_lat) : att?.geo_lat ? Number(att.geo_lat) : null;
    const lng = hasLng ? Number(u.live_lng) : att?.geo_lng ? Number(att.geo_lng) : null;

    let distanceMeters: number | null = null;
    let isOutOfOffice = false;
    let isInOffice = false;

    if (lat != null && lng != null) {
      distanceMeters = calculateDistanceMeters(lat, lng, hq.lat, hq.lng);
      isOutOfOffice = (!att || !att.wfh_mode) && distanceMeters > hq.radiusMeters;
      isInOffice = !isOutOfOffice && (!att || !att.wfh_mode);
    }

    const isWfh = !!att?.wfh_mode || u.work_arrangement === "wfh";
    const workArrangementType = isWfh ? "WFH" : isOutOfOffice ? "Other" : "Office";

    // Activity status evaluation
    let activityState = u.activity_status || "offline";
    if (isCheckedOut || (!isCheckedIn && !u.last_active_at)) {
      activityState = "offline";
    }

    // Tracking status evaluation
    let trackStatus = u.tracking_status || "ended";
    if (isCheckedOut || !isCheckedIn) {
      trackStatus = "ended";
    } else if (u.last_location_ping_at) {
      const diffMins = (Date.now() - new Date(u.last_location_ping_at).getTime()) / 60000;
      if (diffMins > 10) trackStatus = "stale";
    }

    const activeSecs = act?.active_duration_seconds || u.active_duration_seconds || 0;
    const idleSecs = act?.idle_duration_seconds || u.idle_duration_seconds || 0;

    const formatSecs = (s: number) => {
      const hrs = Math.floor(s / 3600);
      const mins = Math.floor((s % 3600) / 60);
      if (hrs > 0) return `${hrs}h ${mins}m`;
      return `${mins}m`;
    };

    monitoredEmployees.push({
      userId: u.id,
      name: u.name,
      email: u.email,
      department: u.department || "General",
      title: u.title || "Employee",
      avatarColor: u.avatar_color || "#2563EB",
      avatarUrl: u.avatar_url || null,
      phone: u.phone || "",
      checkIn: att?.check_in || null,
      checkOut: att?.check_out || null,
      attendanceStatus: att?.status || (isCheckedIn ? "Present" : "Not Checked In"),
      isCheckedIn,
      isCheckedOut,
      workArrangement: workArrangementType,
      wfhTaskNote: att?.wfh_task_note || null,
      activityStatus: activityState, // 'active' | 'idle' | 'offline'
      trackingStatus: trackStatus, // 'active' | 'permission_denied' | 'stale' | 'ended'
      lastActiveAt: act?.last_active_at || u.last_active_at || null,
      lastLocationPingAt: u.last_location_ping_at || null,
      activeDurationStr: formatSecs(activeSecs),
      idleDurationStr: formatSecs(idleSecs),
      activeDurationSeconds: activeSecs,
      idleDurationSeconds: idleSecs,
      mouseCount: act?.mouse_signals_count || 0,
      keyboardCount: act?.keyboard_signals_count || 0,
      scrollCount: act?.scroll_signals_count || 0,
      systemActionCount: act?.system_actions_count || 0,
      lat,
      lng,
      accuracyMeters: u.location_accuracy || null,
      distanceFromHqMeters: distanceMeters,
      distanceFromHqStr: distanceMeters != null ? (distanceMeters > 1000 ? `${(distanceMeters / 1000).toFixed(1)} km` : `${distanceMeters} m`) : "N/A",
      locationName: u.live_location_name || u.work_city || (lat != null ? `${lat}, ${lng}` : "Location Unavailable"),
      isOutOfOffice,
      isInOffice,
    });
  }

  // Aggregation metrics
  const activeCount = monitoredEmployees.filter((e) => e.activityStatus === "active").length;
  const idleCount = monitoredEmployees.filter((e) => e.activityStatus === "idle").length;
  const offlineCount = monitoredEmployees.filter((e) => e.activityStatus === "offline").length;

  const inOfficeCount = monitoredEmployees.filter((e) => e.workArrangement === "Office").length;
  const wfhCount = monitoredEmployees.filter((e) => e.workArrangement === "WFH").length;
  const breachCount = monitoredEmployees.filter((e) => e.isOutOfOffice).length;

  return NextResponse.json({
    date,
    totalEmployees: monitoredEmployees.length,
    activeCount,
    idleCount,
    offlineCount,
    inOfficeCount,
    wfhCount,
    breachCount,
    hq,
    employees: monitoredEmployees,
  });
}
