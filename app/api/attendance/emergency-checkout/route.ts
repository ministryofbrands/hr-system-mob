import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin, supabaseForToken } from "@/lib/supabase";
import { getColomboDate, getColomboTime } from "@/lib/time";

// POST /api/attendance/emergency-checkout — submit emergency checkout request
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const { reason, proofUrl, proofDescription, customTime } = body;

  if (!reason || typeof reason !== "string" || !reason.trim()) {
    return NextResponse.json({ error: "A valid reason for emergency checkout is required." }, { status: 400 });
  }

  const finalProofDesc = (proofDescription && proofDescription.trim()) || (reason && reason.trim()) || null;

  const date = getColomboDate();
  const requestTime = customTime || getColomboTime();

  const db = supabaseForToken(session.token);

  // Check if attendance record exists for today
  const { data: attendanceRecord } = await db
    .from("attendance")
    .select("*")
    .eq("user_id", session.sub)
    .eq("date", date)
    .maybeSingle();

  if (!attendanceRecord || !attendanceRecord.check_in) {
    return NextResponse.json({ error: "You must be checked in today to submit an emergency checkout request." }, { status: 400 });
  }

  if (attendanceRecord.check_out) {
    return NextResponse.json({ error: "You have already checked out for today." }, { status: 400 });
  }

  // Insert emergency checkout request using admin client to guarantee company_id scoping
  const { data: requestRow, error } = await supabaseAdmin
    .from("emergency_checkout_requests")
    .insert({
      user_id: session.sub,
      company_id: session.companyId,
      date,
      request_time: requestTime,
      reason: reason.trim(),
      proof_url: proofUrl ? proofUrl.trim() : null,
      proof_description: finalProofDesc,
      status: "Pending",
    })
    .select(`
      *,
      applicant:users!emergency_checkout_requests_user_id_fkey(name, department, title)
    `)
    .single();

  if (error) {
    console.error("Emergency checkout insert error:", error);
    return NextResponse.json({ error: "Could not submit emergency checkout request: " + error.message }, { status: 500 });
  }

  // Update attendance record immediately with checkout timestamp, hours & Half Day status
  try {
    let calcHours = 4.0;
    if (attendanceRecord.check_in) {
      const [inH, inM] = String(attendanceRecord.check_in).split(":").map(Number);
      const [outH, outM] = String(requestTime).split(":").map(Number);
      calcHours = Math.max(0, Math.round(((outH * 60 + outM - (inH * 60 + inM)) / 60) * 100) / 100);
    }

    const isWfh = attendanceRecord.wfh_mode || String(attendanceRecord.status).includes("WFH");
    const halfDayStatus = isWfh ? "Half Day (WFH)" : "Half Day";
    const emergencyNote = `[🚨 Emergency Checkout at ${requestTime}: ${reason.trim()}]`;

    await supabaseAdmin
      .from("attendance")
      .update({
        check_out: requestTime,
        hours: calcHours,
        status: halfDayStatus,
        notes: attendanceRecord.notes ? `${attendanceRecord.notes} ${emergencyNote}` : emergencyNote,
        updated_at: new Date().toISOString(),
      })
      .eq("id", attendanceRecord.id);
  } catch (attErr) {
    console.error("Error updating attendance record on emergency checkout:", attErr);
  }

  // Notify HR Directors / HR Admins in company
  try {
    const { data: hrUsers } = await supabaseAdmin
      .from("users")
      .select("id")
      .eq("company_id", session.companyId)
      .not("company_id", "is", null)
      .in("role", ["hr_director", "hr_admin", "super_admin", "admin", "hr"]);

    if (hrUsers && hrUsers.length > 0) {
      const notifications = hrUsers.map((u) => ({
        user_id: u.id,
        company_id: session.companyId,
        type: "emergency_checkout",
        title: "Emergency Checkout Request",
        body: `${session.name || "An employee"} has requested emergency checkout: "${reason.slice(0, 60)}..."`,
        link: "/approvals",
      }));
      await supabaseAdmin.from("notifications").insert(notifications);
    }
  } catch (err) {
    console.error("Notification error:", err);
  }

  return NextResponse.json({ ok: true, request: requestRow });
}

// GET /api/attendance/emergency-checkout — list emergency checkout requests
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const isHrOrAdmin = ["hr_director", "hr_admin", "super_admin", "admin", "hr"].includes(session.role);

  let query = supabaseAdmin
    .from("emergency_checkout_requests")
    .select("*, applicant:users!user_id(name, department, title)")
    .order("created_at", { ascending: false });

  if (session.companyId) {
    query = query.eq("company_id", session.companyId);
  }

  if (!isHrOrAdmin) {
    query = query.eq("user_id", session.sub);
  }

  const { data: requests, error } = await query;
  if (error) return NextResponse.json({ error: "Could not fetch emergency checkout requests" }, { status: 500 });

  return NextResponse.json({ requests: requests || [] });
}
