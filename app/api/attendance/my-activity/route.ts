import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate } from "@/lib/time";
import { getCompanyOfficeGeofence, calculateDistanceMeters } from "@/lib/geofence";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const date = getColomboDate();

  // Fetch company HQ location
  const hq = await getCompanyOfficeGeofence(session.companyId);

  // Fetch logged in user status
  const { data: user } = await supabaseAdmin
    .from("users")
    .select(`
      id,
      name,
      email,
      department,
      title,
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
      work_arrangement
    `)
    .eq("id", session.sub)
    .single();

  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  // Fetch attendance record for date
  const { data: att } = await supabaseAdmin
    .from("attendance")
    .select("*")
    .eq("user_id", session.sub)
    .eq("date", date)
    .maybeSingle();

  // Fetch activity log for date
  const { data: actLog } = await supabaseAdmin
    .from("employee_activity_logs")
    .select("*")
    .eq("user_id", session.sub)
    .eq("date", date)
    .maybeSingle();

  const isCheckedIn = !!(att && att.check_in);
  const isCheckedOut = !!(att && att.check_out);

  const hasLat = user.live_lat != null && !isNaN(Number(user.live_lat));
  const hasLng = user.live_lng != null && !isNaN(Number(user.live_lng));
  const lat = hasLat ? Number(user.live_lat) : att?.geo_lat ? Number(att.geo_lat) : null;
  const lng = hasLng ? Number(user.live_lng) : att?.geo_lng ? Number(att.geo_lng) : null;

  let distanceMeters: number | null = null;
  if (lat != null && lng != null) {
    distanceMeters = calculateDistanceMeters(lat, lng, hq.lat, hq.lng);
  }

  const isWfh = !!att?.wfh_mode || user.work_arrangement === "wfh";
  const activeSecs = actLog?.active_duration_seconds || user.active_duration_seconds || 0;
  const idleSecs = actLog?.idle_duration_seconds || user.idle_duration_seconds || 0;

  const formatSecs = (s: number) => {
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    if (hrs > 0) return `${hrs}h ${mins}m`;
    return `${mins}m`;
  };

  return NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      department: user.department,
      title: user.title,
    },
    today: date,
    checkIn: att?.check_in || null,
    checkOut: att?.check_out || null,
    isCheckedIn,
    isCheckedOut,
    workArrangement: isWfh ? "WFH" : "Office",
    activityStatus: isCheckedOut ? "offline" : (user.activity_status || "offline"),
    trackingStatus: isCheckedOut || !isCheckedIn ? "ended" : (user.tracking_status || "ended"),
    lastActiveAt: actLog?.last_active_at || user.last_active_at || null,
    lastLocationPingAt: user.last_location_ping_at || null,
    activeDurationStr: formatSecs(activeSecs),
    idleDurationStr: formatSecs(idleSecs),
    mouseCount: actLog?.mouse_signals_count || 0,
    keyboardCount: actLog?.keyboard_signals_count || 0,
    scrollCount: actLog?.scroll_signals_count || 0,
    systemActionCount: actLog?.system_actions_count || 0,
    lat,
    lng,
    accuracyMeters: user.location_accuracy || null,
    distanceFromHqMeters: distanceMeters,
    distanceFromHqStr: distanceMeters != null ? (distanceMeters > 1000 ? `${(distanceMeters / 1000).toFixed(1)} km` : `${distanceMeters} m`) : "N/A",
    locationName: user.live_location_name || (lat != null ? `${lat}, ${lng}` : "Location Unavailable"),
    hq,
  });
}
