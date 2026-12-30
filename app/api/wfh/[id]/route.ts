import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase";

// PATCH /api/wfh/[id] — HR Director/Admin approves or rejects a WFH request
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const isHrOrAdmin = ["hr_director", "hr_admin", "super_admin", "admin", "hr"].includes(session.role);
  if (!isHrOrAdmin) {
    return NextResponse.json({ error: "Only HR Directors, HR Admins, or Super Admins can action WFH requests." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const { approve, review_note } = body; // boolean, string

  if (typeof approve !== "boolean") {
    return NextResponse.json({ error: "approve (boolean) is required." }, { status: 400 });
  }

  const newStatus = approve ? "Approved" : "Rejected";
  const noteText = typeof review_note === "string" ? review_note.trim() : "";

  // Fetch the request first to validate company scope
  const { data: wfhReq, error: fetchErr } = await supabaseAdmin
    .from("wfh_requests")
    .select("*, requester:users!user_id(name, id)")
    .eq("id", id)
    .eq("company_id", session.companyId)
    .single();

  if (fetchErr || !wfhReq) {
    return NextResponse.json({ error: "WFH request not found." }, { status: 404 });
  }

  if (wfhReq.status !== "Pending") {
    return NextResponse.json({ error: `Request is already ${wfhReq.status}.` }, { status: 400 });
  }

  // Update status and review_note
  const { data: updated, error: updateErr } = await supabaseAdmin
    .from("wfh_requests")
    .update({
      status: newStatus,
      review_note: noteText || null,
      approved_by: session.sub,
      approved_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*, requester:users!user_id(name, department, title)")
    .single();

  if (updateErr) {
    console.error("WFH update error:", updateErr);
    return NextResponse.json({ error: "Could not update WFH request." }, { status: 500 });
  }

  // Notify the employee of the decision
  try {
    const employeeId = wfhReq.requester?.id || wfhReq.user_id;
    await supabaseAdmin.from("notifications").insert({
      user_id: employeeId,
      company_id: session.companyId,
      type: "wfh_decision",
      title: `WFH Request ${newStatus}`,
      body: approve
        ? `Your Work From Home request for ${wfhReq.date} has been approved.${noteText ? ` Note: "${noteText}"` : " You can now check in remotely."}`
        : `Your Work From Home request for ${wfhReq.date} has been rejected.${noteText ? ` Reason: "${noteText}"` : " Please contact HR if you have questions."}`,
      link: "/wfh",
    });
  } catch (err) {
    console.error("WFH decision notification error:", err);
  }

  return NextResponse.json({ ok: true, request: updated });
}
