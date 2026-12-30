import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate, getColomboTime } from "@/lib/time";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { lat, lng, customTime, wfhMode, wfhTaskNote } = await req.json().catch(() => ({}));

  // If company specifically disabled manual touch/screen biometric in company settings, enforce hardware reader
  if (session.companyId && !wfhMode) {
    const { data: comp } = await supabaseAdmin
      .from("companies")
      .select("active_modules")
      .eq("id", session.companyId)
      .maybeSingle();
    const isTouchDisabled = (comp?.active_modules as any)?.disable_manual_touch_biometric === true;
    if (isTouchDisabled) {
      return NextResponse.json(
        { error: "Screen touch biometric scanning is disabled for your company. Please use the physical biometric terminal." },
        { status: 403 }
      );
    }
  }

  const date = getColomboDate();
  const time = customTime || getColomboTime(); // "HH:mm"

  // ---------- WFH Mode ----------
  if (wfhMode) {
    // Verify there is an Approved WFH request for today
    const { data: wfhReq } = await supabaseAdmin
      .from("wfh_requests")
      .select("id, status")
      .eq("user_id", session.sub)
      .eq("request_date", date)
      .eq("status", "approved")
      .maybeSingle();

    if (!wfhReq) {
      return NextResponse.json(
        { error: "WFH Check-In rejected: You do not have an approved Work-From-Home request for today. Please request WFH approval or check in on-site." },
        { status: 403 }
      );
    }

    // Enforce same time windows as biometric scanner
    let status: string;
    if (time <= "09:15") {
      status = "Present (WFH)";
    } else if (time <= "09:30") {
      status = "Late (WFH)";
    } else if (time < "12:30") {
      status = "Late (WFH)";
    } else {
      status = "Half Day (WFH)";
    }

    // Check if already checked in
    const { data: existing } = await supabaseAdmin
      .from("attendance")
      .select("id")
      .eq("user_id", session.sub)
      .eq("date", date)
      .maybeSingle();

    if (existing) {
      const { data: record } = await supabaseAdmin.from("attendance").select("*").eq("id", existing.id).single();
      return NextResponse.json({ record, error: "Already checked in for today" }, { status: 400 });
    }

    const { data: record, error } = await supabaseAdmin
      .from("attendance")
      .insert({
        user_id: session.sub,
        company_id: session.companyId || null,
        date,
        check_in: time,
        status,
        geo_lat: lat ?? null,
        geo_lng: lng ?? null,
        wfh_mode: true,
        wfh_task_note: wfhTaskNote ? wfhTaskNote.trim() : null,
      })
      .select()
      .single();

    if (error) return NextResponse.json({ error: "Could not check in (WFH): " + error.message }, { status: 500 });

    if (lat != null && lng != null) {
      try {
        await supabaseAdmin
          .from("users")
          .update({
            live_lat: lat,
            live_lng: lng,
            last_location_ping_at: new Date().toISOString(),
            live_location_name: "WFH Check-In Location",
          })
          .eq("id", session.sub);
      } catch {}
    }

    return NextResponse.json({ record });
  }

  // ---------- Standard Check-In Mode ----------
  let status: string;
  if (time <= "09:15") {
    status = "Present";
  } else if (time <= "09:30") {
    status = "Late";
  } else if (time < "12:30") {
    status = "Late";
  } else {
    status = "Half Day";
  }

  const { data: existing } = await supabaseAdmin
    .from("attendance")
    .select("id")
    .eq("user_id", session.sub)
    .eq("date", date)
    .maybeSingle();

  if (existing) {
    const { data: record } = await supabaseAdmin.from("attendance").select("*").eq("id", existing.id).single();
    return NextResponse.json({ record, error: "Already checked in for today" }, { status: 400 });
  }

  // Calculate office geofence & breach status
  let geofenceAlert: { isBreached: boolean; distanceMeters: number | null; officeName: string } | null = null;

  if (lat != null && lng != null && session.companyId) {
    try {
      const { getCompanyOfficeGeofence, checkGeofenceBreach } = await import("@/lib/geofence");
      const { notify, notifyRoles } = await import("@/lib/notify");

      const office = await getCompanyOfficeGeofence(session.companyId);
      const breach = checkGeofenceBreach(lat, lng, office);

      if (breach.isBreached) {
        const distStr = breach.distanceMeters && breach.distanceMeters > 1000
          ? `${(breach.distanceMeters / 1000).toFixed(1)} km`
          : `${breach.distanceMeters || 0} m`;

        geofenceAlert = {
          isBreached: true,
          distanceMeters: breach.distanceMeters,
          officeName: office.name,
        };

        // 1. Alert HR Director and HR Admin
        await notifyRoles(
          ["hr_director", "hr_admin"],
          "🚨 Out-of-Office Geofence Alert",
          `${session.name} checked in ${distStr} outside the designated office area (${office.name}).`,
          session.sub,
          session.companyId
        );

        // 2. Alert the employee directly
        await notify(
          session.sub,
          "⚠️ Out-of-Office Area Warning",
          `Your check-in location was recorded ${distStr} outside the office perimeter (${office.name}). HR has been notified.`,
          session.companyId
        );
      }
    } catch (gErr) {
      console.warn("Geofence check warning:", gErr);
    }
  }

  const { data: record, error } = await supabaseAdmin
    .from("attendance")
    .insert({
      user_id: session.sub,
      company_id: session.companyId || null,
      date,
      check_in: time,
      status,
      geo_lat: lat ?? null,
      geo_lng: lng ?? null,
      wfh_mode: false,
    })
    .select()
    .single();

  if (error) {
    console.error("Attendance check-in insert error:", error);
    return NextResponse.json({ error: "Could not check in: " + error.message }, { status: 500 });
  }

  if (lat != null && lng != null) {
    try {
      await supabaseAdmin
        .from("users")
        .update({
          live_lat: lat,
          live_lng: lng,
          last_location_ping_at: new Date().toISOString(),
          live_location_name: "Check-In Location",
        })
        .eq("id", session.sub);
    } catch {}
  }

  return NextResponse.json({ record, geofenceAlert });
}
