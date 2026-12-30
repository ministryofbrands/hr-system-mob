import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboDate } from "@/lib/time";

export async function GET(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "admin", "hr"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json(
      { error: "Forbidden - Attendance lookup restricted to authorized administrative personnel" },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const userId = searchParams.get("userId");
  const date = searchParams.get("date");

  if (!userId || !date) {
    return NextResponse.json({ error: "userId and date query parameters are required" }, { status: 400 });
  }

  const { data: record, error } = await supabaseAdmin
    .from("attendance")
    .select("id, user_id, date, status, check_in, check_out, hours, notes, ot_hours, ot_rate, ot_status, wfh_mode, company_id")
    .eq("user_id", userId)
    .eq("date", date)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, record: record || null });
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const allowedRoles = ["super_admin", "system_admin", "hr_director", "hr_admin", "admin", "hr"];
  if (!session.isPlatformAdmin && !allowedRoles.includes(session.role)) {
    return NextResponse.json(
      { error: "Forbidden - Manual attendance marking is restricted to System Administrators, HR Directors, and HR Admins" },
      { status: 403 }
    );
  }

  try {
    const body = await req.json();
    const { userId, date, status, checkInTime, checkOutTime, note, wfhMode, isOvertime, otHours, otRate, otReason } = body;

    if (!userId || !date || !status) {
      return NextResponse.json({ error: "userId, date, and status are required" }, { status: 400 });
    }

    // Verify employee exists and check company membership
    const { data: targetUser } = await supabaseAdmin
      .from("users")
      .select("id, name, company_id")
      .eq("id", userId)
      .single();

    if (!targetUser) {
      return NextResponse.json({ error: "Target employee not found" }, { status: 404 });
    }

    const companyId = targetUser.company_id || session.companyId;
    if (!session.isPlatformAdmin && session.companyId && targetUser.company_id && targetUser.company_id !== session.companyId) {
      return NextResponse.json({ error: "Forbidden - Cross-tenant attendance modification prohibited" }, { status: 403 });
    }

    // Fetch official company HQ coordinates for location mapping
    let officeLat = 6.9034;
    let officeLng = 79.8542;
    let officeName = "Headquarters Office";

    if (companyId) {
      const { data: company } = await supabaseAdmin
        .from("companies")
        .select("office_lat, office_lng, office_name, active_modules")
        .eq("id", companyId)
        .maybeSingle();

      if (company) {
        if (company.office_lat) officeLat = Number(company.office_lat);
        if (company.office_lng) officeLng = Number(company.office_lng);
        if (company.office_name) officeName = company.office_name;
        const gf = (company.active_modules as any)?.geofence;
        if (gf?.lat && gf?.lng) {
          officeLat = Number(gf.lat);
          officeLng = Number(gf.lng);
          if (gf.name) officeName = gf.name;
        }
      }
    }

    // Calculate base hours if check-in & check-out set
    let calculatedHours: number | null = null;
    if (checkInTime && checkOutTime && status !== "Absent") {
      const [inH, inM] = checkInTime.split(":").map(Number);
      const [outH, outM] = checkOutTime.split(":").map(Number);
      const inMinutes = inH * 60 + inM;
      const outMinutes = outH * 60 + outM;
      if (outMinutes > inMinutes) {
        calculatedHours = Math.round(((outMinutes - inMinutes) / 60) * 100) / 100;
      }
    }

    // Process Overtime (OT) parameters
    const hasOT = !!isOvertime || String(status).includes("Overtime");
    const numOtHours = hasOT ? (Number(otHours) || 2.0) : 0;
    const numOtRate = otRate || "1.5";
    const totalHoursWithOt = status === "Absent" ? 0 : Math.round(((calculatedHours || 8.5) + numOtHours) * 100) / 100;

    // Construct enriched HR Audit Note
    let auditNote = note?.trim() || "";
    if (hasOT) {
      const otAuditTag = `[⚡ Overtime Approved by HR Director: ${numOtHours} hrs @ ${numOtRate}x - ${otReason || "Over-working Authorized"}]`;
      auditNote = auditNote ? `${otAuditTag} ${auditNote}` : otAuditTag;
    }
    const manualTag = `[Manual HR Entry]`;
    if (!auditNote.includes(manualTag)) {
      auditNote = auditNote ? `${manualTag} ${auditNote}` : `${manualTag} Verified by HR`;
    }

    // Normalize status string for postgres enum / check constraint safety
    // Allowed values: 'Present', 'Late', 'Absent', 'On Leave', 'Half Day', 'Present (WFH)', 'Half Day (WFH)'
    const isWfh = !!wfhMode || String(status).includes("WFH");
    let dbStatus = "Present";
    if (status === "Late") dbStatus = "Late";
    else if (status === "Absent") dbStatus = "Absent";
    else if (status === "Half Day") dbStatus = "Half Day";
    else if (status === "On Leave") dbStatus = "On Leave";
    else if (status === "Present (WFH)" || (isWfh && !status.includes("Half Day"))) dbStatus = "Present (WFH)";
    else if (status === "Half Day (WFH)" || (isWfh && status.includes("Half Day"))) dbStatus = "Half Day (WFH)";

    // Check existing attendance record for this user and date
    const { data: existingRecord } = await supabaseAdmin
      .from("attendance")
      .select("id")
      .eq("user_id", userId)
      .eq("date", date)
      .maybeSingle();

    const basePayload: Record<string, any> = {
      user_id: userId,
      date,
      status: dbStatus,
      check_in: dbStatus === "Absent" ? null : (checkInTime || "08:30"),
      check_out: dbStatus === "Absent" ? null : (checkOutTime || "17:00"),
      hours: dbStatus === "Absent" ? 0 : totalHoursWithOt,
      ot_hours: numOtHours,
      ot_rate: numOtRate,
      ot_status: hasOT ? "Approved" : "None",
      notes: auditNote,
      wfh_mode: isWfh,
      wfh_task_note: isWfh ? auditNote : null,
      geo_lat: officeLat,
      geo_lng: officeLng,
      updated_at: new Date().toISOString(),
    };

    if (companyId) {
      basePayload.company_id = companyId;
    }

    let resultData: any = null;
    let resultErr: any = null;

    if (existingRecord) {
      const { data, error } = await supabaseAdmin
        .from("attendance")
        .update(basePayload)
        .eq("id", existingRecord.id)
        .select()
        .single();
      resultData = data;
      resultErr = error;
    } else {
      const { data, error } = await supabaseAdmin
        .from("attendance")
        .insert(basePayload)
        .select()
        .single();
      resultData = data;
      resultErr = error;
    }

    if (resultErr) {
      console.warn("Primary manual attendance save attempt warning (retrying fallback):", resultErr.message || resultErr);
      const simplePayload: Record<string, any> = {
        user_id: userId,
        date,
        status: dbStatus,
        check_in: dbStatus === "Absent" ? null : (checkInTime || "08:30"),
        check_out: dbStatus === "Absent" ? null : (checkOutTime || "17:00"),
        hours: dbStatus === "Absent" ? 0 : totalHoursWithOt,
        wfh_mode: isWfh,
        wfh_task_note: auditNote || null,
        geo_lat: officeLat,
        geo_lng: officeLng,
        updated_at: new Date().toISOString(),
      };
      
      let fallbackRes;
      if (existingRecord) {
        fallbackRes = await supabaseAdmin
          .from("attendance")
          .update(simplePayload)
          .eq("id", existingRecord.id)
          .select()
          .single();
      } else {
        fallbackRes = await supabaseAdmin
          .from("attendance")
          .insert(simplePayload)
          .select()
          .single();
      }

      if (fallbackRes.error) {
        console.error("Fallback manual attendance save error:", fallbackRes.error);
        return NextResponse.json({ error: fallbackRes.error.message || "Could not record manual attendance" }, { status: 500 });
      }

      resultData = fallbackRes.data;
    }

    // Only update live location on users table if marking attendance for TODAY
    const todayColombo = getColomboDate();
    if (date === todayColombo) {
      try {
        await supabaseAdmin
          .from("users")
          .update({
            live_lat: officeLat,
            live_lng: officeLng,
            live_location_name: isWfh ? `WFH Approved (${officeName})` : `${officeName} (Manual HR Entry)`,
            last_location_ping_at: new Date().toISOString(),
          })
          .eq("id", userId);
      } catch {
        // silent user ping update catch
      }
    }

    return NextResponse.json({
      success: true,
      message: `Manual attendance successfully recorded for ${targetUser.name} on ${date}`,
      record: resultData,
    });
  } catch (err: any) {
    console.error("Manual attendance POST exception:", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
