import { NextRequest, NextResponse } from "next/server";
import { getSession, requireRole } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";
import { getColomboTime } from "@/lib/time";

// PATCH /api/attendance/emergency-checkout/[id] — HR Director / HR Admin approve or reject
export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!requireRole(session, ["hr_director", "hr_admin", "super_admin"])) {
    return NextResponse.json({ error: "Forbidden — Only HR Director or Admin can decide emergency checkout requests" }, { status: 403 });
  }

  const { action, rejectionNote } = await req.json().catch(() => ({}));
  if (action !== "approve" && action !== "reject") {
    return NextResponse.json({ error: "Action must be 'approve' or 'reject'" }, { status: 400 });
  }

  const { data: requestRow, error: fetchErr } = await supabaseAdmin
    .from("emergency_checkout_requests")
    .select("*")
    .eq("id", params.id)
    .single();

  if (fetchErr || !requestRow) {
    return NextResponse.json({ error: "Emergency checkout request not found" }, { status: 404 });
  }

  if (requestRow.status !== "Pending") {
    return NextResponse.json({ error: `Request has already been ${requestRow.status.toLowerCase()}` }, { status: 400 });
  }

  const nowIso = new Date().toISOString();

  if (action === "approve") {
    // Update request status to Approved
    const { data: updatedReq, error: updateErr } = await supabaseAdmin
      .from("emergency_checkout_requests")
      .update({
        status: "Approved",
        approved_by: session.sub,
        approved_at: nowIso,
      })
      .eq("id", params.id)
      .select()
      .single();

    if (updateErr) {
      return NextResponse.json({ error: "Could not approve emergency checkout request" }, { status: 500 });
    }

    // Fetch employee's attendance record for the date
    const { data: attRecord } = await supabaseAdmin
      .from("attendance")
      .select("*")
      .eq("user_id", requestRow.user_id)
      .eq("date", requestRow.date)
      .maybeSingle();

    if (attRecord && attRecord.check_in && !attRecord.check_out) {
      const outTime = requestRow.request_time || getColomboTime();
      const [inH, inM] = attRecord.check_in.split(":").map(Number);
      const [outH, outM] = outTime.split(":").map(Number);
      const hours = Math.max(0, Math.round(((outH * 60 + outM - (inH * 60 + inM)) / 60) * 100) / 100);

      // Perform emergency checkout on attendance record
      await supabaseAdmin
        .from("attendance")
        .update({
          check_out: outTime,
          hours,
          status: "Emergency Checkout",
        })
        .eq("id", attRecord.id);
    }

    // Notify employee
    await supabaseAdmin.from("notifications").insert({
      user_id: requestRow.user_id,
      company_id: requestRow.company_id,
      type: "emergency_checkout",
      title: "Emergency Checkout Approved",
      body: `Your emergency checkout request for ${requestRow.date} has been APPROVED by HR Director (${session.name}). Checkout completed.`,
      link: "/attendance",
    });

    return NextResponse.json({ ok: true, request: updatedReq });
  } else {
    // Reject request
    const { data: updatedReq, error: updateErr } = await supabaseAdmin
      .from("emergency_checkout_requests")
      .update({
        status: "Rejected",
        approved_by: session.sub,
        approved_at: nowIso,
        rejection_note: rejectionNote || "Reason not accepted",
      })
      .eq("id", params.id)
      .select()
      .single();

    if (updateErr) {
      return NextResponse.json({ error: "Could not reject emergency checkout request" }, { status: 500 });
    }

    // Notify employee
    await supabaseAdmin.from("notifications").insert({
      user_id: requestRow.user_id,
      company_id: requestRow.company_id,
      type: "emergency_checkout",
      title: "Emergency Checkout Rejected",
      body: `Your emergency checkout request for ${requestRow.date} was REJECTED by HR Director. Note: ${rejectionNote || "Insufficient proof or invalid reason."}`,
      link: "/attendance",
    });

    return NextResponse.json({ ok: true, request: updatedReq });
  }
}
