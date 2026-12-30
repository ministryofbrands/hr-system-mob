import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate } from "@/lib/time";
import { getCompanyOfficeGeofence, calculateDistanceMeters } from "@/lib/geofence";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Only HR Director, HR Admin, and Super Admin (System Administrator) can view employee live map
  if (!session.isPlatformAdmin && !["super_admin", "hr_director", "hr_admin"].includes(session.role)) {
    return NextResponse.json(
      { error: "Forbidden - Real-time employee tracking map is restricted to HR Director, HR Admin, and System Administrator" },
      { status: 403 }
    );
  }

  const url = new URL(req.url);
  const date = url.searchParams.get("date") || getColomboDate();

  // Automatically execute 5:15 PM auto-checkout if past cutoff
  const { performAutoCheckout } = await import("@/lib/autoCheckout");
  await performAutoCheckout(date, session.companyId ?? undefined).catch(() => {});

  // 1. Get the company's real office location & geofence radius
  const hq = await getCompanyOfficeGeofence(session.companyId);

  // 2. Fetch all active employees for this company with their real GPS fields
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
      live_location_name,
      last_location_ping_at,
      work_city
    `)
    .eq("account_status", "active")
    .order("name", { ascending: true });

  if (!session.isPlatformAdmin && session.companyId) {
    userQuery = userQuery.eq("company_id", session.companyId);
  }

  const { data: users, error: userError } = await userQuery;
  if (userError) {
    return NextResponse.json({ error: "Could not fetch employees" }, { status: 500 });
  }

  // 3. Fetch today's attendance records to see who has check-in GPS coordinates
  let attQuery = supabaseAdmin
    .from("attendance")
    .select("id, user_id, date, check_in, check_out, status, geo_lat, geo_lng, wfh_mode, wfh_task_note")
    .eq("date", date);

  const { data: attendanceList } = await attQuery;

  const attendanceMap = new Map<string, any>();
  (attendanceList || []).forEach((att) => {
    attendanceMap.set(att.user_id, att);
  });

  // 4. Build real location markers
  const locatedMarkers: any[] = [];
  const unlocatedEmployees: any[] = [];

  for (const user of users || []) {
    const att = attendanceMap.get(user.id);
    const isCheckedIn = !!att;

    // Strictly check for real check-in GPS coordinates or active live device GPS ping
    const hasCheckInGps = att?.geo_lat != null && att?.geo_lng != null && !isNaN(Number(att.geo_lat)) && !isNaN(Number(att.geo_lng));
    const hasLivePingGps = user.live_lat != null && user.live_lng != null && !isNaN(Number(user.live_lat)) && !isNaN(Number(user.live_lng)) && !!user.last_location_ping_at;

    const hasRealGps = hasCheckInGps || hasLivePingGps;

    const rawLat = hasCheckInGps
      ? Number(att.geo_lat)
      : hasLivePingGps
      ? Number(user.live_lat)
      : null;

    const rawLng = hasCheckInGps
      ? Number(att.geo_lng)
      : hasLivePingGps
      ? Number(user.live_lng)
      : null;

    if (hasRealGps) {
      const lat = rawLat!;
      const lng = rawLng!;
      const distance = calculateDistanceMeters(lat, lng, hq.lat, hq.lng);
      const isOutOfOffice = (!att || !att.wfh_mode) && distance > hq.radiusMeters;

      const distStr = distance > 1000 ? `${(distance / 1000).toFixed(1)} km` : `${distance} m`;
      const locationName = !isOutOfOffice
        ? `${hq.name} (Inside Office Area · ${distStr})`
        : user.live_location_name || user.work_city || `Detected Coordinates (${lat}, ${lng})`;

      locatedMarkers.push({
        attendanceId: att?.id || user.id,
        userId: user.id,
        name: user.name,
        email: user.email,
        department: user.department || "General",
        title: user.title || "Employee",
        avatarColor: user.avatar_color || "#3b82f6",
        avatarUrl: user.avatar_url || null,
        phone: user.phone || "",
        checkIn: att?.check_in || null,
        checkOut: att?.check_out || null,
        status: att?.status || (user.last_location_ping_at ? "Live GPS Online" : "Device Located"),
        isCheckedIn,
        wfhMode: !!att?.wfh_mode,
        wfhTaskNote: att?.wfh_task_note || null,
        lat: Math.round(lat * 100000) / 100000,
        lng: Math.round(lng * 100000) / 100000,
        distanceFromHqMeters: distance,
        isOutOfOffice,
        isInOffice: !isOutOfOffice && !att?.wfh_mode,
        isExactGps: true,
        locationName,
        workCity: user.work_city || user.live_location_name || null,
        lastPingAt: user.last_location_ping_at || null,
      });
    } else {
      unlocatedEmployees.push({
        attendanceId: att?.id || user.id,
        userId: user.id,
        name: user.name,
        email: user.email,
        department: user.department || "General",
        title: user.title || "Employee",
        avatarColor: user.avatar_color || "#3b82f6",
        avatarUrl: user.avatar_url || null,
        phone: user.phone || "",
        checkIn: att?.check_in || null,
        checkOut: att?.check_out || null,
        status: att ? att.status : "No GPS Signal / Offline",
        isCheckedIn,
        wfhMode: att ? !!att.wfh_mode : false,
        wfhTaskNote: att?.wfh_task_note || null,
        isExactGps: false,
        workCity: user.work_city || null,
      });
    }
  }

  const outOfOfficeBreaches = locatedMarkers.filter((m) => m.isOutOfOffice);

  return NextResponse.json({
    date,
    totalEmployees: (users || []).length,
    locatedCount: locatedMarkers.length,
    unlocatedCount: unlocatedEmployees.length,
    outOfOfficeBreachCount: outOfOfficeBreaches.length,
    inOfficeCount: locatedMarkers.filter((m) => !m.wfhMode && !m.isOutOfOffice).length,
    wfhCount: locatedMarkers.filter((m) => m.wfhMode).length,
    hq,
    locations: locatedMarkers,
    unlocatedEmployees,
  });
}
